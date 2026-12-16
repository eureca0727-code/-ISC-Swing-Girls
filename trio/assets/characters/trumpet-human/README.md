# Trumpet motion

Source: user-provided `SwingFriends | Trumpet | Full Motion.zip`.
96 transparent PNG frames preserved in sequence, converted to quality-82 WebP at 288 × 288 with proportional scaling and transparent padding.
No frame rate was supplied; playback uses 24 fps, matching the piano motion. Files are loaded once and reused across performances.

Loading: only the resting frame is requested before START. Remaining frames are interleaved across instruments with two concurrent low-priority requests; undecoded frames never replace the last visible pose.
