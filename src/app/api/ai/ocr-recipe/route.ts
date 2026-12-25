import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { parseRecipe } from "@/lib/ai/recipe-parser";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { overMonthlyQuota } from "@/lib/ai/quota-guard";
import { prisma } from "@/lib/prisma";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    const over = await overMonthlyQuota(user.id);
    if (over) return over;
    const { image } = await req.json();

    if (!image) {
      return NextResponse.json(
        { error: "api_error.image_required" },
        { status: 400 },
      );
    }

    const response = await anthropic.messages.create({
      model: process.env.ANTHROPIC_VISION_MODEL ?? "claude-3-haiku-20240307",
      max_tokens: 2000,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: "image/jpeg",
                data: image,
              },
            },
            {
              type: "text",
              text: "Extract ALL the text from this recipe image exactly as it appears. Include every ingredient, measurement, step, instruction, title, servings, and cooking times. Return ONLY the extracted text, no additional commentary.",
            },
          ],
        },
      ],
    });

    // Anthropic, billed apart from DeepSeek, and it left no trace: only the
    // parseRecipe half of this route was ever counted, so reading a photo of a
    // recipe was half-invisible spend.
    await prisma.aiGeneration.create({
      data: {
        provider: "anthropic",
        model: process.env.ANTHROPIC_VISION_MODEL ?? "claude-3-haiku-20240307",
        promptTokens: response.usage?.input_tokens,
        completionTokens: response.usage?.output_tokens,
        userId: user.id,
      },
    });

    const extractedText = response.content
      .filter((block) => block.type === "text")
      .map((block) => (block as { text: string }).text)
      .join("\n")
      .trim();

    if (!extractedText) {
      return NextResponse.json({
        isRecipe: false,
        confidence: "low" as const,
        recipe: null,
        warnings: ["api_error.ocr_no_text"],
      });
    }

    const result = await parseRecipe(user.id, extractedText);
    return NextResponse.json(result);
  } catch (error) {
    console.error("OCR recipe error:", error);
    return NextResponse.json(
      { error: "api_error.image_process_failed" },
      { status: 500 },
    );
  }
}
