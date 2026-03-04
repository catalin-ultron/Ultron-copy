"use client";
import { useEffect } from "react";
import Intercom from "@intercom/messenger-js-sdk";

export default function IntercomWidget() {
  useEffect(() => {
    Intercom({ app_id: "k6faqs6h", hide_default_launcher: true });
  }, []);
  return null;
}
