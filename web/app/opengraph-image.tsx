import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Supplied wordmark lockup, embedded as a data URI — never recreated as
// hand-drawn SVG/CSS geometry.
const wordmarkBase64 = readFileSync(
  join(process.cwd(), "public/brand/glacier-wordmark.png"),
).toString("base64");
const WORDMARK_ASPECT = 2133 / 673;
const wordmarkHeight = 92;

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background:
            "radial-gradient(ellipse 120% 90% at 50% -20%, rgba(69,106,145,0.45) 0%, rgba(69,106,145,0.1) 45%, transparent 75%), #0A0A0A",
        }}
      >
        <img
          src={`data:image/png;base64,${wordmarkBase64}`}
          width={Math.round(wordmarkHeight * WORDMARK_ASPECT)}
          height={wordmarkHeight}
          alt="GLACIER"
        />
        <div
          style={{
            display: "flex",
            marginTop: 22,
            fontSize: 26,
            letterSpacing: "0.3em",
            color: "#A1A1AA",
          }}
        >
          DIGITAL ASSET MARKET INTELLIGENCE
        </div>
      </div>
    ),
    { ...size },
  );
}
