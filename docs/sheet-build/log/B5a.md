## B5a Abilities and proficiency       approved 19 December 2026
Implementer: GPT-6.3 Astra, medium     Reviewer: Opus 5.5
Must-fix in the review: 0     Open after the fixes: 0     Your review: not given
Limit stops: 0
Size: 147 lines against the brief's 145
Decided after round 1: when several rows match one skill, the strongest rank wins, and skills and saves keep a bonus override from any of them. It's in data-model.md. Astra fixed both should-fix findings at the plan owner's request
Added after the reviews, by opus-5.5: a test for a skill override on the row with the weaker rank, and clearer expected values in the same test file. The plan owner reviewed both
Decided at approval: a separate pull request gives eight other backend assertions the same treatment and adds the rule to AGENTS.md. B5b and B5c start once it has merged
Missed by the loop: none reported
Codex usage when it reached you: 20% window, 25% week
Claude usage at closing: 14% window, 51% week
Agent tokens: claude-opus-5-5 5.2M (4.9M cached); gpt-6.3-astra 3.0M (2.9M cached)
