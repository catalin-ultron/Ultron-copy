"use client";

import { useState, useRef, useEffect, useCallback } from "react";

import { supabase, Lead, Profile } from "@/lib/supabase";
import { INDUSTRIES, ICPS, TONES, STRATEGIES, COMPANY_SIZES, COMPANY_STAGES, PLATFORMS, calcCompleteness } from "@/lib/profile-presets";
import { cn } from "@/lib/utils";