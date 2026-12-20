import { Fragment } from 'react';

import type { CharacterSheet, Feature, FeatureGroup } from '@/api/character-sheet';
import { ActionRow } from '@/components/sheet-blocks/action-row';
import { Block, GroupLabel } from '@/components/sheet-blocks/block';
import { DraftCard } from '@/screens/characters/draft-card';

import { About } from './about';
import { LevelUpCard } from './level-up-card';
import { Notes } from './notes';

/** The highest level the rules go to, so there's nothing to level up to from it. */
const MAX_LEVEL = 20;

/**
 * The Character tab: leveling up, what the character can do and where it came from, who they are,
 * and the player's notes. Leaves out a block with nothing in it.
 */
export function CharacterTab({ sheet }: { sheet: CharacterSheet }) {
    const { classes, total_level, level_up_draft, feature_groups, notes } = sheet;

    return (
        <>
            {level_up_draft ? (
                <DraftCard
                    headingLevel={2}
                    draft={{
                        ...level_up_draft,
                        kind: 'level_up',
                        character_id: sheet.id,
                        character_name: sheet.name,
                        from_level: total_level,
                        // Only the list's wide layout shows the next step, and the sheet isn't sent it.
                        next_step: '',
                    }}
                />
            ) : (
                total_level < MAX_LEVEL && (
                    <LevelUpCard classes={classes} nextLevel={total_level + 1} />
                )
            )}
            {feature_groups.length > 0 && <Features groups={feature_groups} />}
            <About sheet={sheet} />
            {notes !== null && <Notes notes={notes} />}
        </>
    );
}

function Features({ groups }: { groups: FeatureGroup[] }) {
    return (
        <Block title="Features and traits">
            {groups.map(({ label, features }, groupIndex) => (
                // Labels can repeat, such as for two feats taken at the same level.
                <Fragment key={groupIndex}>
                    <GroupLabel first={groupIndex === 0}>{label}</GroupLabel>
                    {features.map((feature, index) => (
                        <ActionRow
                            key={feature.id}
                            name={feature.name}
                            summary={featureLine(feature)}
                            ruled={groupIndex > 0 || index > 0}
                        />
                    ))}
                </Fragment>
            ))}
        </Block>
    );
}

/** The line under a feature's name: its summary, then any options chosen for it. */
function featureLine({ summary, children }: Feature): string | null {
    const options = children.map(({ name }) => name);
    return [summary, ...options].filter(Boolean).join(', ') || null;
}
