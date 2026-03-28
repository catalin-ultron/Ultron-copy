export const dynamic = "force-dynamic";

/**
 * Document generation endpoint — creates DOCX, XLSX, or PDF from structured data.
 *
 * POST /api/generate-doc
 * Body: { type: "docx" | "xlsx" | "pdf", title, content }
 *   - docx: content is { sections: [{ heading, body }] }
 *   - xlsx: content is { sheets: [{ name, columns, rows }] }
 *   - pdf:  content is { sections: [{ heading, body }] }
 *
 * Returns: binary file download
 */

import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function getUser(req: Request) {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: authHeader ? { Authorization: authHeader } : {} },
  });

  if (accessToken) {
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    if (user && !error) return user.id;
  }

  const cookieHeader = req.headers.get("cookie");
  if (cookieHeader) {
    const cookieClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Cookie: cookieHeader } },
    });
    const { data: { user }, error } = await cookieClient.auth.getUser();
    if (user && !error) return user.id;
  }

  return null;
}

// ── DOCX generation ────────────────────────────────────────────────────────

interface DocxSection {
  heading?: string;
  body: string;
}

async function generateDocx(title: string, sections: DocxSection[]): Promise<Buffer> {
  const { Document, Paragraph, Packer, HeadingLevel } = await import("docx");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const children: any[] = [];

  // Title
  children.push(
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 300 },
    })
  );

  for (const section of sections) {
    if (section.heading) {
      children.push(
        new Paragraph({
          text: section.heading,
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 },
        })
      );
    }

    // Split body into paragraphs
    const lines = section.body.split("\n");
    for (const line of lines) {
      if (line.trim().startsWith("- ") || line.trim().startsWith("• ")) {
        children.push(
          new Paragraph({
            text: line.trim().replace(/^[-•]\s*/, ""),
            bullet: { level: 0 },
            spacing: { after: 100 },
          })
        );
      } else if (line.trim()) {
        children.push(
          new Paragraph({
            text: line.trim(),
            spacing: { after: 120 },
          })
        );
      }
    }
  }

  const doc = new Document({
    sections: [{ children }],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

// ── XLSX generation ────────────────────────────────────────────────────────

interface XlsxSheet {
  name?: string;
  columns: string[];
  rows: (string | number | null)[][];
}

async function generateXlsx(title: string, sheets: XlsxSheet[]): Promise<Buffer> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.default.Workbook();
  workbook.creator = "Ultron";
  workbook.created = new Date();

  for (const sheet of sheets) {
    const ws = workbook.addWorksheet(sheet.name || title);

    // Header row
    ws.addRow(sheet.columns);
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1A1A2E" },
    };
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };

    // Auto-width columns
    sheet.columns.forEach((col, i) => {
      const column = ws.getColumn(i + 1);
      column.width = Math.max(col.length + 4, 12);
    });

    // Data rows
    for (const row of sheet.rows) {
      ws.addRow(row);
    }

    // Alternate row colors
    for (let i = 2; i <= sheet.rows.length + 1; i++) {
      if (i % 2 === 0) {
        const row = ws.getRow(i);
        row.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF5F5F5" },
        };
      }
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

// ── PDF generation ─────────────────────────────────────────────────────────

interface PdfSection {
  heading?: string;
  body: string;
}

async function generatePdf(title: string, sections: PdfSection[]): Promise<Buffer> {
  const PDFDocument = (await import("pdfkit")).default;

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 60, bottom: 60, left: 60, right: 60 },
      info: { Title: title, Author: "Ultron" },
    });

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Title
    doc.fontSize(24).font("Helvetica-Bold").text(title, { align: "left" });
    doc.moveDown(0.5);
    doc.moveTo(60, doc.y).lineTo(535, doc.y).strokeColor("#DA4E24").lineWidth(2).stroke();
    doc.moveDown(1);

    for (const section of sections) {
      if (section.heading) {
        doc.fontSize(16).font("Helvetica-Bold").fillColor("#1a1a1a").text(section.heading);
        doc.moveDown(0.3);
      }

      const lines = section.body.split("\n");
      for (const line of lines) {
        if (line.trim().startsWith("- ") || line.trim().startsWith("• ")) {
          doc.fontSize(11).font("Helvetica").fillColor("#333333").text(`  •  ${line.trim().replace(/^[-•]\s*/, "")}`, { indent: 10 });
        } else if (line.trim()) {
          doc.fontSize(11).font("Helvetica").fillColor("#333333").text(line.trim());
        } else {
          doc.moveDown(0.3);
        }
      }
      doc.moveDown(0.8);
    }

    doc.end();
  });
}

// ── Slide deck PDF (images as full-page slides) ────────────────────────────

async function generateSlidePdf(title: string, slideImages: string[]): Promise<Buffer> {
  const PDFDocument = (await import("pdfkit")).default;

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    // Landscape A4 for presentation slides
    const doc = new PDFDocument({
      size: [842, 595], // A4 landscape in points
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      info: { Title: title, Author: "Ultron" },
      autoFirstPage: false,
    });

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    for (let i = 0; i < slideImages.length; i++) {
      doc.addPage();
      try {
        const imgBuffer = Buffer.from(slideImages[i], "base64");
        doc.image(imgBuffer, 0, 0, {
          width: 842,
          height: 595,
          fit: [842, 595],
          align: "center",
          valign: "center",
        });
      } catch {
        // If image fails, add a placeholder
        doc.fontSize(24).font("Helvetica").fillColor("#999").text(
          `Slide ${i + 1}`,
          0, 280,
          { align: "center", width: 842 }
        );
      }
    }

    doc.end();
  });
}

// ── Handler ────────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  try {
    const userId = await getUser(req);
    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { type, title, content } = await req.json();

    if (!type || !title || !content) {
      return Response.json({ error: "Missing type, title, or content" }, { status: 400 });
    }

    let buffer: Buffer;
    let contentType: string;
    let extension: string;

    switch (type) {
      case "docx": {
        buffer = await generateDocx(title, content.sections || []);
        contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        extension = "docx";
        break;
      }
      case "xlsx": {
        buffer = await generateXlsx(title, content.sheets || []);
        contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        extension = "xlsx";
        break;
      }
      case "pdf": {
        // If slideImages are provided, generate a slide deck PDF
        if (content.slideImages?.length > 0) {
          buffer = await generateSlidePdf(title, content.slideImages);
        } else {
          buffer = await generatePdf(title, content.sections || []);
        }
        contentType = "application/pdf";
        extension = "pdf";
        break;
      }
      default:
        return Response.json({ error: `Unsupported type: ${type}. Use docx, xlsx, or pdf.` }, { status: 400 });
    }

    const filename = `${title.replace(/[\u2014\u2013\u2012]/g, "-").replace(/[^a-zA-Z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").toLowerCase()}.${extension}`;

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch (err) {
    console.error("[Generate Doc] Error:", err);
    return Response.json({ error: "Document generation failed" }, { status: 500 });
  }
}
