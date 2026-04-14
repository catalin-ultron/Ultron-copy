import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

type Action =
  | "rewrite"
  | "improve"
  | "simplify"
  | "expand"
  | "fix_grammar"
  | "translate"
  | "summarize"
  | "custom";

interface EditorRequestBody {
  text: string;
  instruction?: string;
  action: Action;
  language?: string;
}

const SYSTEM_PROMPT = `You are an expert writing assistant integrated into a document editor.
The user has selected text and wants you to modify it.
Return ONLY the modified text — no explanations, no markdown fences, no preamble.
Preserve the original formatting style (HTML tags if present).`;

const ACTION_INSTRUCTIONS: Record<Action, string | null> = {
  rewrite: "Rewrite the following text while preserving its meaning",
  improve: "Improve the writing quality, clarity, and flow",
  simplify: "Simplify the language to be more accessible",
  expand: "Expand on this text with more detail and depth",
  fix_grammar: "Fix any grammar, spelling, or punctuation errors",
  translate: "Translate to {language}",
  summarize: "Summarize the key points concisely",
  custom: null,
};

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {},
      },
    }
  );
}

function buildUserMessage(body: EditorRequestBody): string {
  const { text, instruction, action, language } = body;

  let directive: string;

  if (action === "custom") {
    directive = instruction || "Modify the following text";
  } else {
    directive = ACTION_INSTRUCTIONS[action]!;
    if (action === "translate") {
      directive = directive.replace("{language}", language || "English");
    }
  }

  return `${directive}:\n\n${text}`;
}

export async function POST(request: NextRequest) {
  try {
    const supabase = getSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as EditorRequestBody;

    if (!body.text || typeof body.text !== "string") {
      return NextResponse.json(
        { error: "Missing or invalid 'text' field" },
        { status: 400 }
      );
    }

    if (!body.action || !ACTION_INSTRUCTIONS.hasOwnProperty(body.action)) {
      return NextResponse.json(
        { error: "Missing or invalid 'action' field" },
        { status: 400 }
      );
    }

    if (body.action === "translate" && !body.language) {
      return NextResponse.json(
        { error: "The 'language' field is required for the translate action" },
        { status: 400 }
      );
    }

    if (body.action === "custom" && !body.instruction) {
      return NextResponse.json(
        { error: "The 'instruction' field is required for the custom action" },
        { status: 400 }
      );
    }

    const openclawUrl = process.env.OPENCLAW_API_URL;
    const openclawToken = process.env.OPENCLAW_AUTH_TOKEN;
    const openclawModel =
      process.env.OPENCLAW_MODEL || "anthropic/claude-3.5-sonnet";

    if (!openclawUrl || !openclawToken) {
      return NextResponse.json(
        { error: "AI service is not configured" },
        { status: 503 }
      );
    }

    const userMessage = buildUserMessage(body);

    const response = await fetch(openclawUrl + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + openclawToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: openclawModel,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userMessage },
        ],
        stream: false,
        max_tokens: 4096,
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("OpenClaw API error:", response.status, errorText);
      return NextResponse.json(
        { error: "AI service request failed" },
        { status: 502 }
      );
    }

    const data = await response.json();
    const result = data.choices?.[0]?.message?.content?.trim();

    if (!result) {
      return NextResponse.json(
        { error: "No result returned from AI service" },
        { status: 502 }
      );
    }

    return NextResponse.json({ result });
  } catch (error) {
    console.error("Editor AI route error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
