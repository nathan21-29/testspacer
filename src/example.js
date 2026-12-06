export async function exampleWorksheet() {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.15, 0.12, 0.23);

  const text = (value, x, y, size = 12, face = font) => {
    page.drawText(value, { x, y: 792 - y, size, font: face, color: ink });
  };
  const rule = (x1, y1, x2, y2) => {
    page.drawLine({ start: { x: x1, y: 792 - y1 }, end: { x: x2, y: 792 - y2 }, color: ink, thickness: 0.85 });
  };

  text('Algebra practice', 54, 85, 26, bold);
  text('Show your work for each question.', 54, 109);
  rule(54, 127, 558, 127);
  text('1. Solve for x:  3x + 7 = 22', 54, 160);
  text('2. Factor the expression:  x^2 + 5x + 6', 54, 200);
  text('3. Find the area of the triangle below.', 54, 240);
  rule(90, 322, 198, 322);
  rule(90, 322, 118, 262);
  rule(118, 262, 198, 322);
  text('12 cm', 126, 341, 10);
  text('8 cm', 62, 294, 10);
  text('4. A notebook costs $6. Which expression gives the cost of n notebooks?', 54, 380);
  text('(a) 6n', 71, 402);
  text('(b) n + 6', 203, 402);
  text('(c) n - 6', 71, 420);
  text('(d) n / 6', 203, 420);
  text('5. Solve for y in the equation below.', 54, 461);
  text('\\(\\frac{y-3}{4} = 2\\)', 68, 482);
  text('1', 303, 755, 10);
  return new File([await pdf.save()], 'Algebra practice.pdf', { type: 'application/pdf' });
}
