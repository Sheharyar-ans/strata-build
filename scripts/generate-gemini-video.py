"""
Optional helper to regenerate public/media/hero-construction.mp4 using
Google Gemini Omni 1.2 Flash (gemini-omni-1.2-flash) once GEMINI_API_KEY is set.

Usage:
  pip install -U google-genai
  set GEMINI_API_KEY=your_api_key_here
  python scripts/generate-gemini-video.py
"""

import os
import sys
from pathlib import Path

def main() -> int:
    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if not api_key:
        print("Error: GEMINI_API_KEY environment variable is not set.", file=sys.stderr)
        return 1

    try:
        from google import genai
    except ImportError:
        print("Error: google-genai is not installed. Run: pip install -U google-genai", file=sys.stderr)
        return 1

    root = Path(__file__).resolve().parent.parent
    first_frame = root / "public" / "media" / "stage-01.jpg"
    last_frame = root / "public" / "media" / "stage-06.jpg"
    out_path = root / "public" / "media" / "hero-construction.mp4"

    if not first_frame.exists() or not last_frame.exists():
        print("Error: stage-01.jpg and stage-06.jpg must exist in public/media/.", file=sys.stderr)
        return 1

    client = genai.Client(api_key=api_key)
    print("Uploading first and last architectural keyframes to Gemini Files API...")
    f1 = client.files.upload(file=str(first_frame))
    f2 = client.files.upload(file=str(last_frame))

    prompt = (
        "Photorealistic 10-second architectural construction timelapse from an elevated 3/4 golden-hour drone camera: "
        "an empty Mediterranean hillside parcel transforms step-by-step through excavation, concrete retaining walls and "
        "deep foundations, steel columns and cantilevered concrete slabs with a brief tower crane, board-formed concrete "
        "and honed travertine walls with cedar louvers and floor-to-ceiling low-iron glass, filling the cantilevered "
        "infinity pool, illuminating warm interior lights, and finishing with mature olive and cypress trees."
    )

    print("Generating 10s 1080p video via gemini-omni-1.2-flash...")
    interaction = client.interactions.create(
        model="gemini-omni-1.2-flash",
        input=[
            {"type": "text", "text": prompt},
            {"type": "image", "uri": f1.uri, "mime_type": "image/jpeg", "role": "first_frame"},
            {"type": "image", "uri": f2.uri, "mime_type": "image/jpeg", "role": "last_frame"},
        ],
        config={
            "aspect_ratio": "16:9",
            "resolution": "1080p",
            "duration_seconds": 10,
        },
    )

    video_bytes = getattr(interaction, "output_video", None)
    if not video_bytes:
        print("Error: No video returned in interaction response.", file=sys.stderr)
        return 1

    out_path.write_bytes(video_bytes)
    print(f"Saved Gemini video to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
