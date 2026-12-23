## B5c Casting and resources       approved 20 December 2026
Implementer: Gemini 4 Neon on Antigravity, high effort     Reviewer: GPT-6.3 Astra on Codex, medium effort
Must-fix in the review: 8     Open after the fixes: 0     Your review: not given
Limit stops: 0
Size: 417 lines against the brief's 240
Reviewers: GPT-6.2 Sol did rounds 1 and 2. Round 2 found 1 new must-fix, caused by the round 1 fixes. GPT-6.3 Astra did rounds 3 and 4 at the plan owner's request, on the late changes only
Added after round 2, by opus-5.5 at the plan owner's request: a simplification of both services, and fixes for the round 2 must-fix and should-fix 10. The simplification caused 2 must-fix bugs, which round 3 caught and round 4 confirmed fixed
Decided after round 2: an unknown maximum and an unlimited one are both null, and `unlimited` tells them apart. F5 adds the field to the contract type and fixtures, and shows them as "2/?" and "∞"
Missed by the loop: the review's open question wasn't clear in the pull request -> step pull requests now start with the plan owner's questions, in full (#45)
Codex usage when it reached you: 31% window, 5% week
Claude usage at closing: 40% window, 59% week
Agent tokens: claude-opus-5-5 17.6M (16.9M cached); gemini-4-neon 24.4M (23.8M cached); gpt-6.2-sol 4.6M (4.3M cached); gpt-6.3-astra 5.0M (4.8M cached)
