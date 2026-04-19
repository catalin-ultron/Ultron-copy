-- Atomic webhook counter for fundraising jobs.
-- Fixes race condition in maybeCompleteJob where two simultaneous webhooks
-- both read webhooks_received=0, both increment to 1, and the job never completes.
-- Uses SELECT FOR UPDATE to serialize concurrent calls.

CREATE OR REPLACE FUNCTION fundraising_job_tick(p_job_id uuid)
RETURNS json LANGUAGE plpgsql AS $$
DECLARE
  v_job fundraising_jobs%ROWTYPE;
  v_new_count int;
  v_expected int;
  v_completed boolean;
BEGIN
  SELECT * INTO v_job FROM fundraising_jobs WHERE id = p_job_id FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'job not found');
  END IF;

  v_new_count := COALESCE(v_job.webhooks_received, 0) + 1;
  v_expected  := COALESCE(jsonb_array_length(v_job.sources), 1);
  v_completed := v_new_count >= v_expected;

  UPDATE fundraising_jobs
  SET
    webhooks_received = v_new_count,
    status            = CASE WHEN v_completed THEN 'completed' ELSE v_job.status END,
    completed_at      = CASE WHEN v_completed THEN NOW()::text ELSE v_job.completed_at END
  WHERE id = p_job_id;

  RETURN json_build_object('completed', v_completed, 'webhooks_received', v_new_count);
END;
$$;
