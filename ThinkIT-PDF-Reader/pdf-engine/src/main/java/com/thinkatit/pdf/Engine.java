package com.thinkatit.pdf;

import java.io.*;
import java.nio.charset.StandardCharsets;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.text.PDFTextStripper;

/** Local PDF processing bridge used by Think@IT PDF Edit. */
public final class Engine {
  private static void require(boolean ok, String message) { if (!ok) throw new IllegalArgumentException(message); }
  public static void main(String[] a) {
    try {
      require(a.length >= 2, "Usage: inspect|metadata|add-text input.pdf [output.pdf] [arguments]");
      String op=a[0]; File in=new File(a[1]); require(in.isFile(),"Input PDF not found");
      try (PDDocument doc=Loader.loadPDF(in)) {
        switch(op) {
          case "inspect" -> {
            PDFTextStripper stripper=new PDFTextStripper();
            System.out.println("PAGES="+doc.getNumberOfPages());
            System.out.println("TEXT_BEGIN");
            System.out.print(stripper.getText(doc));
            System.out.println("\nTEXT_END");
          }
          case "metadata" -> {
            require(a.length>=4,"metadata input output title author [subject]");
            var info=doc.getDocumentInformation();
            info.setTitle(a[3]); info.setAuthor(a.length>4?a[4]:""); info.setSubject(a.length>5?a[5]:"");
            doc.save(a[2]);
          }
          case "add-text" -> {
            require(a.length>=8,"add-text input output page x y size text");
            int page=Integer.parseInt(a[3]); float x=Float.parseFloat(a[4]), y=Float.parseFloat(a[5]), size=Float.parseFloat(a[6]);
            require(page>=1 && page<=doc.getNumberOfPages(),"Page out of range");
            String text=a[7];
            PDPage p=doc.getPage(page-1);
            try(PDPageContentStream cs=new PDPageContentStream(doc,p,PDPageContentStream.AppendMode.APPEND,true,true)) {
              cs.beginText(); cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA),Math.max(6,Math.min(72,size)));
              cs.newLineAtOffset(Math.max(0,x),Math.max(0,y)); cs.showText(text); cs.endText();
            }
            doc.save(a[2]);
          }
          default -> throw new IllegalArgumentException("Unknown operation: "+op);
        }
      }
    } catch(Exception e) { System.err.println("PDF engine error: "+e.getMessage()); System.exit(2); }
  }
}