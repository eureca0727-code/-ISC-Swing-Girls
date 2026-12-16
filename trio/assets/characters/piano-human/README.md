# Piano full-motion frames

Source: user-provided `SwingFriends | Piano | Full Motion.zip` (96 transparent PNG frames, 788 × 790).
Frames retain their original sequence, numbered 001–096. Web assets are 288 × 288 WebP, quality 82, with transparency retained.
No frame rate was supplied in the archive. The player uses 24 fps (four seconds per sequence), matching the app's existing animation cadence.
The first frame is the resting pose. A piano note starts the sequence; subsequent notes do not interrupt an unfinished cycle. Existing roof jumps and lighting remain controlled by the performance input.
The original archive is not required at runtime.

Loading: only the resting frame is requested before START. Remaining frames are interleaved across instruments with two concurrent low-priority requests; undecoded frames never replace the last visible pose.
