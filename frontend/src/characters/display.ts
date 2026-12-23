import { splitGraphemes } from 'unicode-segmenter/grapheme';

import type {
    Ability,
    ActionType,
    Alignment,
    Attack,
    CastingSource,
    CharacterSheet,
    Item,
    Language,
    Proficiency,
    Rank,
    Resource,
    ResetOn,
    SavingThrow,
} from '@/api/character-sheet';
import type { CharacterSummary, CreationDraft, Draft, LevelUpDraft } from '@/api/characters';

/** The meter and text a hit point component renders, including the unavailable state. */
export type HitPointDisplay = {
    /** Null when the current or maximum hit points are missing, or the maximum is zero. */
    meter: { filled: number; hurt: boolean } | null;
    line: {
        current: string | null;
        /** The text after the current value, or the whole fallback line when current is null. */
        rest: string;
    };
};

/** Approved title, progress text and button labels for a draft at one layout size. */
export type DraftCopy = {
    title: string;
    detail: string;
    resumeLabel: string;
    /** Names the draft, since every Resume button's visible label reads the same. */
    resumeAccessibilityLabel: string;
};

/** Shared progress and next-step sentences prepared for either draft kind. */
type DraftSentences = {
    progress: string;
    /** Empty when the next step has no approved phrase. */
    nextSentence: string;
};

/** Formats ancestry, ordered classes and subclasses, leaving out missing parts. */
export function subtitle(character: Pick<CharacterSummary, 'ancestry' | 'classes'>): string {
    return formatSubtitle(character, false);
}

/**
 * Formats the character sheet plate subtitle. Unlike the character list, a single class keeps its
 * level because the level sits on the token badge rather than in its own labeled column.
 */
export function sheetSubtitle(character: Pick<CharacterSummary, 'ancestry' | 'classes'>): string {
    return formatSubtitle(character, true);
}

function formatSubtitle(
    { ancestry, classes }: Pick<CharacterSummary, 'ancestry' | 'classes'>,
    includeSingleLevel: boolean,
): string {
    const race = ancestry.subrace_name || ancestry.race_name;

    const classText = classes
        .map(({ name, level }) =>
            includeSingleLevel || classes.length > 1
                ? `${name.toLowerCase()} ${level}`
                : name.toLowerCase(),
        )
        .join(' / ');
    const subclasses = classes.map(({ subclass_name }) => subclass_name).filter(Boolean);
    const summary = [race, classText].filter(Boolean).join(' ');

    if (!summary) return 'Race and class not set';

    const text = race ? summary : capitalize(summary);
    return subclasses.length ? `${text}, ${subclasses.join(', ')}` : text;
}

/**
 * The first whitespace-separated word of a character's name, for the compact sheet header.
 *
 * @param name - The character's full name.
 */
export function firstName(name: string): string {
    const trimmed = name.trim();
    return trimmed.split(/\s+/)[0] ?? '';
}

/**
 * Formats a modifier or bonus with an explicit sign (`+2`, `+0`, `-1`), or null when unset.
 *
 * @param value - The signed bonus to format, or null when it cannot be derived.
 */
export function formatSigned(value: number | null): string | null {
    if (value === null) return null;
    return value >= 0 ? `+${value}` : String(value);
}

/**
 * Writes a spell level as `1st`, `2nd` and so on.
 *
 * @param level - A spell or slot level from 1 to 9. The teens would come out wrong.
 */
export function ordinal(level: number): string {
    return ['1st', '2nd', '3rd'][level - 1] ?? `${level}th`;
}

/** The Play tab's action groups, as headings. */
export const ACTION_TYPE_LABELS: Record<ActionType, string> = {
    action: 'Action',
    bonus_action: 'Bonus action',
    reaction: 'Reaction',
    no_action: 'No action needed',
};

/**
 * The weapon properties an attack's line shows: the SRD's only ones that change the roll. The
 * distance already covers reach and thrown.
 */
const ROLL_PROPERTIES = /^(finesse|heavy|versatile)\b/i;

/**
 * Writes the line under an attack's name: what it takes when that isn't an action, its distance,
 * the properties that change the roll, then the API's summary. Null when there is none of that.
 */
export function attackLine(attack: Attack): string | null {
    const properties = attack.properties
        .filter((property) => ROLL_PROPERTIES.test(property))
        // "Versatile (1d10)" reads as "versatile 1d10" in the middle of a line.
        .map((property) => property.toLowerCase().replace(/[()]/g, ''));
    const line = [
        attack.action_type !== 'action' && ACTION_TYPE_LABELS[attack.action_type],
        attackDistance(attack),
        ...properties,
        attack.summary,
    ]
        .filter(Boolean)
        .join(', ');

    return line ? capitalize(line) : null;
}

/** An attack's thrown range when it has one, otherwise its range or its melee reach. */
function attackDistance({ reach, range }: Attack): string | null {
    if (range) {
        const distance = `${range.normal}${range.long === null ? '' : `/${range.long}`} ft`;
        return reach === null ? distance : `${distance} thrown`;
    }
    return reach === null ? null : `Melee, ${reach} ft`;
}

const REST_LABELS: Record<ResetOn, string> = {
    short_rest: 'Short rest',
    long_rest: 'Long rest',
    dawn: 'Dawn',
    manual: 'By hand',
};

/** Formats when a resource recovers, such as `Long rest` or `Short rest`. */
export function restLabel(resetOn: ResetOn): string {
    return REST_LABELS[resetOn];
}

/** Older sheets can still include unavailable pools. Keep spent, unknown and unlimited ones. */
export function visibleResources(sheet: CharacterSheet): Resource[] {
    return sheet.resources.filter(({ maximum }) => maximum !== 0);
}

/** The line under a resource's name: the API's summary, or when the uses come back. */
export function resourceSummary({ summary, reset_on }: Resource): string {
    return summary ?? restLabel(reset_on);
}

/** Full ability names in sentence case, for ability tiles and saving throws. */
export const ABILITY_NAMES: Record<Ability, string> = {
    str: 'Strength',
    dex: 'Dexterity',
    con: 'Constitution',
    int: 'Intelligence',
    wis: 'Wisdom',
    cha: 'Charisma',
};

/**
 * Gives saving throws the shape of skills, so both show in the same rows.
 *
 * @param savingThrows - The sheet's saving throws, whose order is kept.
 */
export function savingThrowRows(savingThrows: SavingThrow[]) {
    return savingThrows.map(({ ability, proficient, bonus }) => ({
        key: ability,
        name: ABILITY_NAMES[ability],
        rank: proficient ? ('proficient' as const) : null,
        bonus,
    }));
}

/** A number tile's caption and value, in the shape `NumberTiles` takes. */
type Tile = { label: string; value: string | null };

/** The passive scores as number tiles, in the frames' order. */
export function passiveTiles({
    perception,
    investigation,
    insight,
}: CharacterSheet['passives']): Tile[] {
    return [
        { label: 'Perception', value: perception?.toString() ?? null },
        { label: 'Investigation', value: investigation?.toString() ?? null },
        { label: 'Insight', value: insight?.toString() ?? null },
    ];
}

const PROFICIENCY_RANK_SUFFIX: Partial<Record<Rank, string>> = {
    half: ' (half proficient)',
    expertise: ' (expertise)',
};

/**
 * Formats proficiencies and languages as labeled rows for the Stats tab: Armor, Weapons, Tools,
 * optional Other when present, and Languages. Preserves API order and shows "None" when empty.
 *
 * @param proficiencies - Equipment, tool and other proficiencies, in the API's order.
 * @param languages - Known languages, in the API's order.
 */
export function proficiencyValues(
    proficiencies: Proficiency[],
    languages: Language[],
): { label: string; value: string }[] {
    const byCategory = (category: Proficiency['category']) =>
        proficiencies.filter((entry) => entry.category === category);
    const other = byCategory('other');

    const rows = [
        { label: 'Armor', value: formatProficiencyList(byCategory('armor')) },
        { label: 'Weapons', value: formatProficiencyList(byCategory('weapon')) },
        { label: 'Tools', value: formatProficiencyList(byCategory('tool')) },
    ];
    if (other.length > 0) {
        rows.push({ label: 'Other', value: formatProficiencyList(other) });
    }
    rows.push({
        label: 'Languages',
        value: languages.length > 0 ? languages.map(({ name }) => name).join(', ') : 'None',
    });

    return rows;
}

function formatProficiencyList(entries: Proficiency[]): string {
    if (entries.length === 0) return 'None';

    return entries
        .map(({ name, rank }, index) => {
            const label = index === 0 ? name : lowercaseStart(name);
            const suffix = rank ? (PROFICIENCY_RANK_SUFFIX[rank] ?? '') : '';
            return `${label}${suffix}`;
        })
        .join(', ');
}

/** Lowercases the first grapheme cluster without changing the rest of the text. */
function lowercaseStart(text: string): string {
    const firstGrapheme = splitGraphemes(text).next().value ?? '';
    return firstGrapheme.toLowerCase() + text.slice(firstGrapheme.length);
}

/** A casting card's ability, save DC and spell attack as number tiles, such as `Cha`, `15`, `+7`. */
export function castingTiles({ ability, save_dc, attack_bonus }: CastingSource): Tile[] {
    return [
        { label: 'Ability', value: ability && ABILITY_NAMES[ability].slice(0, 3) },
        { label: 'Save DC', value: save_dc.value?.toString() ?? null },
        { label: 'Attack', value: formatSigned(attack_bonus.value) },
    ];
}

const SLOT_LABELS = new Map([
    ['worn', 'Worn'],
    ['in_hand', 'In hand'],
    ['belt', 'Belt'],
]);

/**
 * The mark on an item's row: Attuned, or else where it's equipped. A slot the app doesn't know is
 * the player's own text. Null when it's neither.
 */
export function itemMark({ attuned, equipped_slot }: Item): string | null {
    if (attuned) return 'Attuned';
    return equipped_slot && (SLOT_LABELS.get(equipped_slot) ?? equipped_slot);
}

/** Writes an alignment in words, such as `Chaotic neutral`. */
export function alignmentLabel(alignment: Alignment): string {
    return capitalize(alignment.replace('_', ' '));
}

/**
 * Uppercases the first grapheme cluster without changing the rest of the text. Splitting by
 * grapheme keeps an accented letter or a joined emoji whole.
 */
function capitalize(text: string): string {
    const firstGrapheme = splitGraphemes(text).next().value ?? '';
    // Slice by the original length because uppercasing can expand a grapheme, such as ß to SS.
    return firstGrapheme.toUpperCase() + text.slice(firstGrapheme.length);
}

/**
 * The first grapheme cluster of a name, uppercased, for a character token. Splitting by grapheme
 * keeps an accented letter or a joined emoji whole.
 *
 * @param name - The character or draft name, or null for an empty token.
 */
export function initial(name: string | null): string {
    const firstGrapheme = splitGraphemes(name?.trim() ?? '').next().value ?? '';
    return firstGrapheme.toUpperCase();
}

/**
 * Formats actual hit points and a ten-segment meter; temporary points only affect the text.
 *
 * @param points.current - The remaining hit points, or null when they are not set.
 * @param points.maximum - The hit point maximum, or null when it is not set. A nonpositive maximum hides the meter.
 * @param points.temporary - The temporary hit points to append to the text without filling the meter.
 */
export function hitPoints({
    current,
    maximum,
    temporary,
}: CharacterSummary['hit_points']): HitPointDisplay {
    if (current === null || maximum === null || maximum <= 0) {
        return { meter: null, line: { current: null, rest: 'Hit points not set' } };
    }

    const filled = filledSegments(current, maximum);

    return {
        meter: { filled, hurt: current * 2 < maximum },
        line: {
            current: String(current),
            rest: `/${maximum} hit points${temporary > 0 ? `, ${temporary} temporary` : ''}`,
        },
    };
}

/** Counts filled segments in the ten-segment meter. The maximum must be positive. */
function filledSegments(current: number, maximum: number): number {
    if (current <= 0) return 0;
    if (current >= maximum) return 10;

    const hpFraction = current / maximum;
    // Scale the remaining HP to ten segments and round to the nearest whole segment.
    const roundedSegments = Math.round(hpFraction * 10);

    // Partial health stays between one and nine, even if rounding gives zero or ten.
    return Math.max(1, Math.min(9, roundedSegments));
}

const NUMBER_WORDS = [
    'zero',
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
    'ten',
];

const NEXT_STEP_PHRASES = new Map([
    ['choose_class', 'choosing a class'],
    ['ability_score_or_feat', 'an ability increase or a feat'],
]);

/**
 * Formats either draft kind; compact phone copy omits the next step and uses a short button label.
 *
 * @param draft - The unfinished creation or level-up whose title and progress to format.
 * @param compact - Whether to use the shorter phone title, detail, and Resume label.
 */
export function draftCopy(draft: Draft, compact: boolean): DraftCopy {
    const completed = numberWord(draft.completed_choices);
    const total = numberWord(draft.total_choices);

    const choiceNoun = draft.total_choices === 1 ? 'choice' : 'choices';
    const progress = `${completed} of ${total} ${choiceNoun} made.`;

    const nextStep = NEXT_STEP_PHRASES.get(draft.next_step);
    const nextSentence = nextStep ? `Next up is ${nextStep}.` : '';

    return draft.kind === 'creation'
        ? creationDraftCopy(draft, compact, { progress, nextSentence })
        : levelUpDraftCopy(draft, compact, { progress, nextSentence });
}

/**
 * Spells out a count from zero to ten in lowercase, and writes larger counts in digits.
 *
 * @param n - The count to write.
 */
export function numberWord(n: number): string {
    return NUMBER_WORDS[n] ?? n.toString();
}

/**
 * Formats creation copy for phone or wide layouts, including the unnamed title fallback.
 *
 * @param draft - The unfinished creation draft whose name supplies the title.
 * @param compact - Whether to use the shorter phone copy.
 * @param sentences.progress - The completed and total choice counts already formatted as a sentence.
 * @param sentences.nextSentence - The approved next-step sentence, or an empty string to omit it.
 */
function creationDraftCopy(
    draft: CreationDraft,
    compact: boolean,
    { progress, nextSentence }: DraftSentences,
): DraftCopy {
    const confirmation = 'Nothing is added to your list until you confirm.';
    const sentences = compact
        ? [`Creation, ${progress}`, confirmation]
        : [capitalize(progress), nextSentence, confirmation];
    // A blank name counts as no name, for both the title and the Resume button.
    const name = draft.name?.trim() || null;

    return {
        title: creationDraftTitle(name, compact),
        detail: sentences.filter(Boolean).join(' '),
        resumeLabel: compact ? 'Resume' : 'Resume creation',
        resumeAccessibilityLabel: name
            ? `Resume creation of ${name}`
            : 'Resume creation of a new character',
    };
}

/**
 * Formats a creation title, keeping unnamed drafts as "New character".
 *
 * @param name - The trimmed creation draft name, or null to use New character.
 * @param compact - Whether to omit the new-character suffix from a named draft.
 */
function creationDraftTitle(name: string | null, compact: boolean): string {
    if (!name) return 'New character';
    if (compact) return name;

    return `${name}, new character`;
}

/**
 * Formats level-up copy, placing levels in the phone detail or the wide title.
 *
 * @param draft - The level-up draft supplying the character name and starting and target levels.
 * @param compact - Whether to use the shorter phone copy.
 * @param sentences.progress - The completed and total choice counts already formatted as a sentence.
 * @param sentences.nextSentence - The approved next-step sentence, or an empty string to omit it.
 */
function levelUpDraftCopy(
    draft: LevelUpDraft,
    compact: boolean,
    { progress, nextSentence }: DraftSentences,
): DraftCopy {
    const confirmation = 'Nothing changes on the sheet until you confirm.';
    const levels = `level ${draft.from_level} to ${draft.to_level}`;
    const sentences = compact
        ? [`${capitalize(levels)}, ${progress}`, confirmation]
        : [capitalize(progress), nextSentence, confirmation];

    return {
        title: compact ? draft.character_name : `${draft.character_name}, ${levels}`,
        detail: sentences.filter(Boolean).join(' '),
        resumeLabel: compact ? 'Resume' : 'Resume level-up',
        resumeAccessibilityLabel: `Resume level-up for ${draft.character_name}`,
    };
}
