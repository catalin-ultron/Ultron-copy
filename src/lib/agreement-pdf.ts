/**
 * Server-side agreement PDF generation using PDFKit.
 *
 * The LLM writes the agreement content text; this module turns it into a
 * professional, branded PDF document with headers, numbered sections,
 * signature blocks, and footer.
 */
import "server-only";
import PDFDocument from "pdfkit";

// ── Types ────────────────────────────────────────────────────────────────────

export interface AgreementPDFOptions {
  /** Document title shown at the top */
  title: string;
  /** Full agreement body text. Sections are separated by \n\n, subsections by \n. */
  content: string;
  /** Optional effective date (defaults to today) */
  date?: string;
  /** Signer names for the signature block */
  signerNames?: string[];
  /** Company or sender name for branding */
  companyName?: string;
}

export interface TemplateVariables {
  /** Disclosing / first party name */
  party_a?: string;
  /** Receiving / second party name */
  party_b?: string;
  /** Party A company */
  company_a?: string;
  /** Party B company */
  company_b?: string;
  /** Effective date */
  effective_date?: string;
  /** Agreement duration */
  duration?: string;
  /** Dollar amount / value */
  amount?: string;
  /** Scope of work description */
  scope?: string;
  /** Jurisdiction / governing law */
  jurisdiction?: string;
  /** Payment terms */
  payment_terms?: string;
  [key: string]: string | undefined;
}

// ── PDF Generation ───────────────────────────────────────────────────────────

/**
 * Generate a professionally formatted agreement PDF.
 * Returns a Buffer of the complete PDF file.
 */
export async function generateAgreementPDF(
  opts: AgreementPDFOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: "LETTER",
        margins: { top: 72, bottom: 72, left: 72, right: 72 },
        // REQUIRED: the footer loop at the bottom of this function uses
        // doc.bufferedPageRange() + doc.switchToPage(i) to stamp "Page X of
        // Y" on every page. Without bufferPages:true, pdfkit flushes each
        // page as it's generated and switchToPage throws an out-of-bounds
        // error — surfaced to the agent as "PDF rendering hit a bounds
        // error" and blocking all agreement generation.
        bufferPages: true,
        info: {
          Title: opts.title,
          Author: opts.companyName || "Ultron",
          Creator: "Ultron Agreement System",
        },
      });

      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const effectiveDate =
        opts.date ||
        new Date().toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        });

      // ── Header line ──
      doc
        .rect(72, 50, pageWidth, 2)
        .fill("#18181b");

      // ── Title ──
      doc
        .font("Helvetica-Bold")
        .fontSize(22)
        .fillColor("#18181b")
        .text(opts.title.toUpperCase(), 72, 72, {
          width: pageWidth,
          align: "center",
        });

      // ── Date line ──
      doc
        .moveDown(0.4)
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#71717a")
        .text(`Effective Date: ${effectiveDate}`, { align: "center" });

      // ── Separator ──
      const afterTitle = doc.y + 16;
      doc
        .moveTo(72, afterTitle)
        .lineTo(72 + pageWidth, afterTitle)
        .strokeColor("#e4e4e7")
        .lineWidth(0.5)
        .stroke();

      doc.y = afterTitle + 20;

      // ── Body content ──
      // Split into paragraphs by double newline
      const paragraphs = opts.content.split(/\n\n+/);
      let sectionNum = 0;

      for (const para of paragraphs) {
        const trimmed = para.trim();
        if (!trimmed) continue;

        // Check if we need a new page (within 100pt of bottom)
        if (doc.y > doc.page.height - doc.page.margins.bottom - 100) {
          doc.addPage();
        }

        // Detect section headers: lines that are ALL CAPS or start with a number followed by a period
        const isHeader =
          /^[A-Z][A-Z\s\-:]{4,}$/.test(trimmed.split("\n")[0]) ||
          /^\d+\.\s+[A-Z]/.test(trimmed);

        if (isHeader) {
          sectionNum++;
          const lines = trimmed.split("\n");
          const headerLine = lines[0];
          const bodyLines = lines.slice(1).join("\n").trim();

          // Section header
          doc
            .moveDown(0.6)
            .font("Helvetica-Bold")
            .fontSize(12)
            .fillColor("#18181b")
            .text(
              /^\d+\./.test(headerLine)
                ? headerLine
                : `${sectionNum}. ${headerLine}`,
              { width: pageWidth }
            );

          // Section body
          if (bodyLines) {
            doc
              .moveDown(0.3)
              .font("Helvetica")
              .fontSize(10.5)
              .fillColor("#3f3f46")
              .text(bodyLines, {
                width: pageWidth,
                lineGap: 3,
                align: "justify",
              });
          }
        } else {
          // Regular paragraph
          doc
            .moveDown(0.4)
            .font("Helvetica")
            .fontSize(10.5)
            .fillColor("#3f3f46")
            .text(trimmed, {
              width: pageWidth,
              lineGap: 3,
              align: "justify",
            });
        }
      }

      // ── Signature Block ──
      const signers = opts.signerNames || [];
      if (signers.length > 0) {
        // Ensure enough space for signatures
        if (doc.y > doc.page.height - doc.page.margins.bottom - 200) {
          doc.addPage();
        }

        doc.moveDown(2);

        // Separator before signatures
        doc
          .moveTo(72, doc.y)
          .lineTo(72 + pageWidth, doc.y)
          .strokeColor("#e4e4e7")
          .lineWidth(0.5)
          .stroke();

        doc.y += 16;

        doc
          .font("Helvetica-Bold")
          .fontSize(12)
          .fillColor("#18181b")
          .text("SIGNATURES", { width: pageWidth });

        doc.moveDown(0.3);
        doc
          .font("Helvetica")
          .fontSize(10)
          .fillColor("#71717a")
          .text(
            "By signing below, the parties agree to be bound by the terms of this agreement.",
            { width: pageWidth }
          );

        doc.moveDown(1.5);

        // Two-column layout for 2 signers, single column for others
        const colWidth = signers.length === 2 ? pageWidth / 2 - 20 : pageWidth;

        for (let i = 0; i < signers.length; i++) {
          const xOffset =
            signers.length === 2 && i === 1 ? 72 + pageWidth / 2 + 20 : 72;
          const yBase =
            signers.length === 2 && i === 1 ? doc.y - 80 : doc.y;

          // Signature line
          doc
            .moveTo(xOffset, yBase + 30)
            .lineTo(xOffset + Math.min(colWidth, 220), yBase + 30)
            .strokeColor("#a1a1aa")
            .lineWidth(0.5)
            .stroke();

          doc
            .font("Helvetica-Bold")
            .fontSize(10)
            .fillColor("#18181b")
            .text(signers[i], xOffset, yBase + 36, { width: colWidth });

          doc
            .font("Helvetica")
            .fontSize(9)
            .fillColor("#a1a1aa")
            .text("Signature", xOffset, yBase + 14, { width: colWidth });

          doc
            .font("Helvetica")
            .fontSize(9)
            .fillColor("#a1a1aa")
            .text(`Date: _______________`, xOffset, yBase + 52, {
              width: colWidth,
            });

          if (signers.length !== 2 || i !== 0) {
            doc.y = yBase + 80;
          }
        }
      }

      // ── Footer on every page ──
      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);

        // Footer line
        const footY = doc.page.height - 50;
        doc
          .moveTo(72, footY)
          .lineTo(72 + pageWidth, footY)
          .strokeColor("#e4e4e7")
          .lineWidth(0.5)
          .stroke();

        // Footer text
        doc
          .font("Helvetica")
          .fontSize(8)
          .fillColor("#a1a1aa")
          .text(
            opts.companyName || "Ultron",
            72,
            footY + 6,
            { width: pageWidth / 2, align: "left" }
          );

        doc
          .font("Helvetica")
          .fontSize(8)
          .fillColor("#a1a1aa")
          .text(
            `Page ${i + 1} of ${pages.count}`,
            72 + pageWidth / 2,
            footY + 6,
            { width: pageWidth / 2, align: "right" }
          );
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

// ── Built-in Templates ───────────────────────────────────────────────────────

const TEMPLATES: Record<string, (v: TemplateVariables) => string> = {
  nda: (v) => `MUTUAL NON-DISCLOSURE AGREEMENT

This Mutual Non-Disclosure Agreement ("Agreement") is entered into as of ${v.effective_date || "[Date]"} by and between:

${v.party_a || v.company_a || "[Party A]"} ("Disclosing Party")
and
${v.party_b || v.company_b || "[Party B]"} ("Receiving Party")

collectively referred to as the "Parties."

RECITALS
The Parties wish to explore a potential business relationship and, in connection with this exploration, may disclose confidential and proprietary information to each other.

DEFINITION OF CONFIDENTIAL INFORMATION
"Confidential Information" means any non-public information disclosed by either Party to the other Party, whether orally, in writing, or by any other means, that is designated as confidential or that reasonably should be understood to be confidential given the nature of the information and the circumstances of disclosure. This includes, but is not limited to, business plans, financial data, customer lists, technical data, trade secrets, product roadmaps, and proprietary software or algorithms.

OBLIGATIONS OF RECEIVING PARTY
The Receiving Party agrees to:
(a) Hold the Confidential Information in strict confidence;
(b) Not disclose the Confidential Information to any third party without the prior written consent of the Disclosing Party;
(c) Use the Confidential Information solely for the purpose of evaluating or pursuing a business relationship between the Parties;
(d) Protect the Confidential Information using the same degree of care it uses to protect its own confidential information, but in no event less than reasonable care.

EXCLUSIONS
This Agreement does not apply to information that:
(a) Is or becomes publicly available through no fault of the Receiving Party;
(b) Was known to the Receiving Party prior to disclosure;
(c) Is independently developed by the Receiving Party without use of the Confidential Information;
(d) Is rightfully obtained from a third party without restriction on disclosure.

TERM AND DURATION
This Agreement shall remain in effect for ${v.duration || "two (2) years"} from the Effective Date. The obligations of confidentiality shall survive the termination of this Agreement for a period of ${v.duration || "two (2) years"}.

RETURN OF MATERIALS
Upon termination of this Agreement or upon request by the Disclosing Party, the Receiving Party shall promptly return or destroy all copies of Confidential Information in its possession.

GOVERNING LAW
This Agreement shall be governed by and construed in accordance with the laws of ${v.jurisdiction || "the State of Delaware"}, without regard to its conflict of law provisions.

ENTIRE AGREEMENT
This Agreement constitutes the entire agreement between the Parties with respect to the subject matter hereof and supersedes all prior or contemporaneous agreements, understandings, or representations.`,

  consulting: (v) => `CONSULTING SERVICES AGREEMENT

This Consulting Services Agreement ("Agreement") is entered into as of ${v.effective_date || "[Date]"} by and between:

${v.party_a || v.company_a || "[Client]"} ("Client")
and
${v.party_b || v.company_b || "[Consultant]"} ("Consultant")

SCOPE OF SERVICES
${v.scope || "The Consultant shall provide professional consulting services as mutually agreed upon by both parties. Specific deliverables, timelines, and milestones shall be defined in individual Statements of Work (SOWs) attached to this Agreement."}

COMPENSATION
The Client agrees to compensate the Consultant ${v.amount ? `in the amount of ${v.amount}` : "at the agreed-upon rate"}. ${v.payment_terms || "Payment shall be made within thirty (30) days of receipt of invoice."}

TERM
This Agreement shall commence on the Effective Date and continue for ${v.duration || "twelve (12) months"}, unless terminated earlier in accordance with the provisions herein.

INDEPENDENT CONTRACTOR
The Consultant is an independent contractor and not an employee, partner, or agent of the Client. The Consultant shall be solely responsible for all taxes, insurance, and other obligations arising from the Consultant's status as an independent contractor.

INTELLECTUAL PROPERTY
All work product, deliverables, and materials created by the Consultant in the course of performing services under this Agreement ("Work Product") shall be the sole and exclusive property of the Client. The Consultant hereby assigns all rights, title, and interest in the Work Product to the Client.

CONFIDENTIALITY
The Consultant agrees to maintain the confidentiality of all proprietary and confidential information of the Client. This obligation shall survive the termination of this Agreement for a period of two (2) years.

TERMINATION
Either Party may terminate this Agreement with thirty (30) days' written notice. The Client shall pay for all services rendered through the date of termination.

LIMITATION OF LIABILITY
The Consultant's total liability under this Agreement shall not exceed the total fees paid by the Client during the twelve (12) months preceding the claim.

GOVERNING LAW
This Agreement shall be governed by the laws of ${v.jurisdiction || "the State of Delaware"}.`,

  service: (v) => `SERVICE AGREEMENT

This Service Agreement ("Agreement") is entered into as of ${v.effective_date || "[Date]"} by and between:

${v.party_a || v.company_a || "[Service Provider]"} ("Provider")
and
${v.party_b || v.company_b || "[Client]"} ("Client")

SERVICES
${v.scope || "The Provider agrees to deliver the services described herein to the Client in a professional and timely manner."}

FEES AND PAYMENT
${v.amount ? `The total fee for services is ${v.amount}.` : "Fees shall be as agreed upon by both parties."} ${v.payment_terms || "Invoices are due within thirty (30) days of receipt. Late payments shall accrue interest at 1.5% per month."}

SERVICE LEVEL
The Provider shall perform all services in a professional manner consistent with industry standards. The Provider shall use commercially reasonable efforts to meet any deadlines specified in applicable Statements of Work.

TERM AND RENEWAL
This Agreement is effective for ${v.duration || "one (1) year"} from the Effective Date and shall automatically renew for successive one-year terms unless either Party provides sixty (60) days' written notice of non-renewal.

WARRANTIES
The Provider warrants that:
(a) It has the right and authority to enter into this Agreement;
(b) The services will be performed in a professional and workmanlike manner;
(c) The services will conform to the specifications set forth in the applicable Statement of Work.

INDEMNIFICATION
Each Party agrees to indemnify and hold harmless the other Party from any claims, damages, or expenses arising from the indemnifying Party's breach of this Agreement or negligent acts.

TERMINATION
Either Party may terminate this Agreement for cause upon thirty (30) days' written notice if the other Party materially breaches this Agreement and fails to cure such breach within the notice period.

GOVERNING LAW
This Agreement shall be governed by the laws of ${v.jurisdiction || "the State of Delaware"}.`,

  freelance: (v) => `FREELANCE WORK AGREEMENT

This Freelance Work Agreement ("Agreement") is made as of ${v.effective_date || "[Date]"} between:

${v.party_a || v.company_a || "[Client]"} ("Client")
and
${v.party_b || v.company_b || "[Freelancer]"} ("Freelancer")

PROJECT DESCRIPTION
${v.scope || "The Freelancer agrees to complete the project as described and agreed upon by both parties."}

COMPENSATION
${v.amount ? `The Client agrees to pay the Freelancer ${v.amount} for the completed work.` : "Compensation shall be as mutually agreed."} ${v.payment_terms || "50% due upon signing, 50% upon project completion."}

TIMELINE
The project shall be completed within ${v.duration || "the agreed-upon timeframe"}. Delays caused by the Client (such as delayed feedback or content) shall extend the deadline accordingly.

REVISIONS
The project fee includes up to two (2) rounds of revisions. Additional revisions beyond this scope will be billed at the Freelancer's standard hourly rate.

INTELLECTUAL PROPERTY
Upon receipt of full payment, the Client shall own all rights to the final deliverables. The Freelancer retains the right to display the work in their portfolio unless otherwise agreed in writing.

CANCELLATION
If the Client cancels the project after work has begun, the Client shall pay for all work completed up to the cancellation date, with a minimum charge of 25% of the total project fee.

INDEPENDENT CONTRACTOR
The Freelancer is an independent contractor. This Agreement does not create an employer-employee relationship.

GOVERNING LAW
This Agreement shall be governed by the laws of ${v.jurisdiction || "the State of Delaware"}.`,
};

/**
 * Get template content with variables substituted.
 * Returns null if the template name is unknown.
 */
export function getTemplateContent(
  templateName: string,
  variables: TemplateVariables = {}
): string | null {
  const builder = TEMPLATES[templateName.toLowerCase()];
  if (!builder) return null;
  return builder(variables);
}

/** List available template names */
export function listTemplates(): string[] {
  return Object.keys(TEMPLATES);
}
