import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await context.params;
    const safeName = path.basename(filename);

    if (!/^[a-z0-9\-]+\.(jpg|jpeg|png)$/i.test(safeName)) {
      return NextResponse.json({ error: "File tidak valid." }, { status: 400 });
    }

    const filePath = path.join(
      process.cwd(),
      "public",
      "uploads",
      "proofs",
      safeName
    );
    const data = await readFile(filePath);
    const contentType = safeName.toLowerCase().endsWith(".png")
      ? "image/png"
      : "image/jpeg";

    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Bukti pembayaran tidak ditemukan." },
      { status: 404 }
    );
  }
}
