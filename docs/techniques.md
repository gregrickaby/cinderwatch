# Techniques

One row per approach tried.

| Case | Approach | Commit | Judged by | Status | Result |
| --- | --- | --- | --- | --- | --- |
| Desktop camera drift | Fixed frame at (0,0) zoom 1 when `isDesktop()` and not panning; shake off on desktop | f6e210c | Claude (check-camera.js, Chrome QA) | kept | Matrix steady to 1e-9 during play and boss; touch still follows |
| Muddy desktop render | Desktop texel floor `max(1, min(dpr, 2))`, maxPix 3.7e6, maxIH 1440, width cap 2600; half blur and dither, grain .02 | 078f5d8 | Claude (screenshot pair, Chrome QA); Greg to judge by playing | kept | 1920x1080 renders 1920 wide at 120 fps; touch bit-identical |
| Desktop mis-clicks | Mouse taps need button 0 on the primary pointer; tap acts only if the pad under pointerup matches pointerdown; a press on a HUD button acts only if released on it; no tap within 120 ms after a pan; pointer capture while panning; steady hover ring | this slice | Claude (check-input.js, Chrome QA) | kept | Right-click, cross-pad release and post-pan taps do nothing; touch unchanged |
