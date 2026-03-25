/**
 * Google Stitch deck generation — uses the official @google/stitch-sdk.
 *
 * Stitch generates high-fidelity UI screens from text prompts. We repurpose
 * this to create presentation slides, carousels, and visual decks by prompting
 * each "screen" as a slide with specific content.
 */

import { Stitch, StitchToolClient } from "@google/stitch-sdk";

export interface StitchDeckConfig {
  apiKey: string;
}

/**
 * Create a configured Stitch SDK instance.
 */
function createStitchClient(config: StitchDeckConfig): Stitch {
  const client = new StitchToolClient({
    apiKey: config.apiKey,
    baseUrl: "https://stitch.googleapis.com/mcp",
    timeout: 300_000, // 5 min — generation can be slow
  });
  return new Stitch(client);
}

/**
 * Generate a full deck: multiple slides, each as a Stitch screen.
 * Returns base64 images for each slide.
 */
export async function generateDeck(
  config: StitchDeckConfig,
  title: string,
  slides: Array<{ slidePrompt: string }>
): Promise<Array<{ index: number; image: string; screenId: string }>> {
  const sdk = createStitchClient(config);

  // Create a project for this deck
  let project;
  try {
    project = await sdk.createProject(title);
  } catch (err) {
    console.error("[Stitch] Failed to create project, continuing without:", err);
  }

  const results: Array<{ index: number; image: string; screenId: string }> = [];

  // Generate slides sequentially (respecting rate limits)
  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    try {
      let screen;
      if (project) {
        screen = await project.generate(slide.slidePrompt);
      } else {
        // Fallback: create a temporary project per slide
        const tempProject = await sdk.createProject(`${title} - Slide ${i + 1}`);
        screen = await tempProject.generate(slide.slidePrompt);
      }

      // Get the screenshot image URL and download as base64
      const imageUrl = await screen.getImage();
      if (imageUrl) {
        const imgRes = await fetch(imageUrl, { redirect: "follow" });
        if (imgRes.ok) {
          const arrayBuf = await imgRes.arrayBuffer();
          const base64 = Buffer.from(arrayBuf).toString("base64");
          results.push({ index: i, image: base64, screenId: screen.id });
        } else {
          console.error(`[Stitch] Failed to download slide ${i + 1} image: ${imgRes.status}`);
        }
      }
    } catch (err) {
      console.error(`[Stitch] Failed to generate slide ${i + 1}:`, err);
      // Continue with remaining slides
    }
  }

  return results;
}
