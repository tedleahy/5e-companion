SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: clear_character_effect_source_details(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.clear_character_effect_source_details() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  UPDATE character_effects
  SET source_character_feature_id = NULL, source_character_spell_id = NULL, source_character_item_id = NULL
  WHERE source_character_id = OLD.id
    AND num_nonnulls(source_character_feature_id, source_character_spell_id, source_character_item_id) > 0;
  RETURN OLD;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: ar_internal_metadata; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ar_internal_metadata (
    key character varying NOT NULL,
    value character varying,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL
);


--
-- Name: character_actions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.character_actions (
    id bigint NOT NULL,
    character_id bigint NOT NULL,
    name text NOT NULL,
    action_type text NOT NULL,
    origin jsonb DEFAULT '{}'::jsonb NOT NULL,
    state jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    CONSTRAINT character_actions_origin_object_check CHECK ((jsonb_typeof(origin) = 'object'::text)),
    CONSTRAINT character_actions_state_object_check CHECK ((jsonb_typeof(state) = 'object'::text))
);


--
-- Name: character_actions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.character_actions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: character_actions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.character_actions_id_seq OWNED BY public.character_actions.id;


--
-- Name: character_classes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.character_classes (
    id bigint NOT NULL,
    character_id bigint NOT NULL,
    name text NOT NULL,
    subclass_name text,
    level integer NOT NULL,
    "position" integer NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    class_id bigint,
    subclass_id bigint,
    spellcasting_ability_override text,
    spell_save_dc_override integer,
    spell_attack_bonus_override integer,
    CONSTRAINT character_classes_casting_ability_check CHECK ((spellcasting_ability_override = ANY (ARRAY['str'::text, 'dex'::text, 'con'::text, 'int'::text, 'wis'::text, 'cha'::text]))),
    CONSTRAINT character_classes_level_check CHECK ((level > 0)),
    CONSTRAINT character_classes_position_check CHECK (("position" >= 0))
);


--
-- Name: character_classes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.character_classes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: character_classes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.character_classes_id_seq OWNED BY public.character_classes.id;


--
-- Name: character_drafts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.character_drafts (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    character_id bigint,
    kind text NOT NULL,
    base_character_lock_version integer,
    state jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    CONSTRAINT character_drafts_base_lock_version_check CHECK (((base_character_lock_version IS NULL) OR (base_character_lock_version >= 0))),
    CONSTRAINT character_drafts_kind_check CHECK ((kind = ANY (ARRAY['creation'::text, 'level_up'::text]))),
    CONSTRAINT character_drafts_kind_requirements_check CHECK ((((kind = 'creation'::text) AND (character_id IS NULL) AND (base_character_lock_version IS NULL)) OR ((kind = 'level_up'::text) AND (character_id IS NOT NULL) AND (base_character_lock_version IS NOT NULL)))),
    CONSTRAINT character_drafts_state_object_check CHECK ((jsonb_typeof(state) = 'object'::text))
);


--
-- Name: character_drafts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.character_drafts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: character_drafts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.character_drafts_id_seq OWNED BY public.character_drafts.id;


--
-- Name: character_effects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.character_effects (
    id bigint NOT NULL,
    character_id bigint NOT NULL,
    effect_key text NOT NULL,
    name text NOT NULL,
    is_concentration boolean DEFAULT false NOT NULL,
    state jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    condition_id bigint,
    source_character_id bigint,
    source_character_feature_id bigint,
    source_character_spell_id bigint,
    source_character_item_id bigint,
    source_monster_id bigint,
    source_kind text NOT NULL,
    source_actor_key text,
    source_name text,
    source_instance_key text,
    rounds_tick_on text,
    notes text,
    expiry_triggers text[] DEFAULT '{}'::text[] NOT NULL,
    remaining_rounds integer,
    CONSTRAINT character_effects_concentration_check CHECK (((NOT is_concentration) OR ((condition_id IS NULL) AND (source_instance_key IS NOT NULL) AND (source_kind = ANY (ARRAY['character_spell'::text, 'character_item'::text, 'manual'::text])) AND ((source_character_id IS NULL) OR (source_character_id = character_id)) AND (NOT ('concentration_end'::text = ANY (expiry_triggers)))))),
    CONSTRAINT character_effects_expiry_triggers_check CHECK (((expiry_triggers <@ ARRAY['short_rest'::text, 'long_rest'::text, 'concentration_end'::text, 'source_end'::text, 'hit_points_regained'::text]) AND ((NOT (expiry_triggers && ARRAY['concentration_end'::text, 'source_end'::text])) OR (source_instance_key IS NOT NULL)))),
    CONSTRAINT character_effects_rounds_actor_check CHECK (((rounds_tick_on <> ALL (ARRAY['start_of_source_turn'::text, 'end_of_source_turn'::text])) OR (source_actor_key IS NOT NULL))),
    CONSTRAINT character_effects_rounds_check CHECK ((((remaining_rounds IS NULL) AND (rounds_tick_on IS NULL)) OR ((remaining_rounds IS NOT NULL) AND (remaining_rounds > 0) AND (rounds_tick_on IS NOT NULL) AND (rounds_tick_on = ANY (ARRAY['start_of_source_turn'::text, 'end_of_source_turn'::text, 'start_of_target_turn'::text, 'end_of_target_turn'::text]))))),
    CONSTRAINT character_effects_source_kind_check CHECK ((source_kind = ANY (ARRAY['character_feature'::text, 'character_spell'::text, 'character_item'::text, 'character'::text, 'external'::text, 'manual'::text]))),
    CONSTRAINT character_effects_source_link_count_check CHECK (((num_nonnulls(source_character_feature_id, source_character_spell_id, source_character_item_id, source_monster_id) <= 1) AND (num_nonnulls(source_character_id, source_monster_id) <= 1))),
    CONSTRAINT character_effects_source_link_kind_check CHECK ((((source_character_feature_id IS NULL) OR ((source_kind = 'character_feature'::text) AND (source_character_id IS NOT NULL))) AND ((source_character_spell_id IS NULL) OR ((source_kind = 'character_spell'::text) AND (source_character_id IS NOT NULL))) AND ((source_character_item_id IS NULL) OR ((source_kind = 'character_item'::text) AND (source_character_id IS NOT NULL))) AND ((source_character_id IS NULL) OR (source_kind = ANY (ARRAY['character_feature'::text, 'character_spell'::text, 'character_item'::text, 'character'::text]))) AND ((source_monster_id IS NULL) OR (source_kind = 'external'::text)))),
    CONSTRAINT character_effects_state_object_check CHECK ((jsonb_typeof(state) = 'object'::text))
);


--
-- Name: character_effects_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.character_effects_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: character_effects_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.character_effects_id_seq OWNED BY public.character_effects.id;


--
-- Name: character_features; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.character_features (
    id bigint NOT NULL,
    character_id bigint NOT NULL,
    name text NOT NULL,
    description text,
    state jsonb DEFAULT '{}'::jsonb NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    feature_id bigint,
    trait_id bigint,
    origins jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT character_features_catalog_link_check CHECK ((num_nonnulls(feature_id, trait_id) <= 1)),
    CONSTRAINT character_features_origins_array_check CHECK ((jsonb_typeof(origins) = 'array'::text)),
    CONSTRAINT character_features_position_check CHECK (("position" >= 0)),
    CONSTRAINT character_features_state_object_check CHECK ((jsonb_typeof(state) = 'object'::text))
);


--
-- Name: character_features_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.character_features_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: character_features_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.character_features_id_seq OWNED BY public.character_features.id;


--
-- Name: character_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.character_items (
    id bigint NOT NULL,
    character_id bigint NOT NULL,
    equipment_id bigint,
    container_item_id bigint,
    name text NOT NULL,
    quantity integer DEFAULT 1 NOT NULL,
    equipped boolean DEFAULT false NOT NULL,
    attuned boolean DEFAULT false NOT NULL,
    equipped_slot text,
    notes text,
    "position" integer DEFAULT 0 NOT NULL,
    state jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    origins jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT character_items_origins_array_check CHECK ((jsonb_typeof(origins) = 'array'::text)),
    CONSTRAINT character_items_quantity_and_position_check CHECK (((quantity > 0) AND ("position" >= 0))),
    CONSTRAINT character_items_state_object_check CHECK ((jsonb_typeof(state) = 'object'::text))
);


--
-- Name: character_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.character_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: character_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.character_items_id_seq OWNED BY public.character_items.id;


--
-- Name: character_languages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.character_languages (
    id bigint NOT NULL,
    character_id bigint NOT NULL,
    language_id bigint,
    name text NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    origins jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT character_languages_origins_array_check CHECK ((jsonb_typeof(origins) = 'array'::text))
);


--
-- Name: character_languages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.character_languages_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: character_languages_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.character_languages_id_seq OWNED BY public.character_languages.id;


--
-- Name: character_proficiencies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.character_proficiencies (
    id bigint NOT NULL,
    character_id bigint NOT NULL,
    proficiency_id bigint,
    name text NOT NULL,
    category text NOT NULL,
    rank text NOT NULL,
    ability text,
    rank_override text,
    bonus_override integer,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    origins jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT character_proficiencies_ability_check CHECK ((ability = ANY (ARRAY['str'::text, 'dex'::text, 'con'::text, 'int'::text, 'wis'::text, 'cha'::text]))),
    CONSTRAINT character_proficiencies_category_check CHECK ((category = ANY (ARRAY['skill'::text, 'saving_throw'::text, 'weapon'::text, 'armor'::text, 'tool'::text, 'other'::text]))),
    CONSTRAINT character_proficiencies_origins_array_check CHECK ((jsonb_typeof(origins) = 'array'::text)),
    CONSTRAINT character_proficiencies_rank_check CHECK (((rank = ANY (ARRAY['half'::text, 'proficient'::text, 'expertise'::text])) AND (rank_override = ANY (ARRAY['half'::text, 'proficient'::text, 'expertise'::text]))))
);


--
-- Name: character_proficiencies_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.character_proficiencies_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: character_proficiencies_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.character_proficiencies_id_seq OWNED BY public.character_proficiencies.id;


--
-- Name: character_resources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.character_resources (
    id bigint NOT NULL,
    character_id bigint NOT NULL,
    character_class_id bigint,
    key text NOT NULL,
    name text NOT NULL,
    current integer NOT NULL,
    maximum_override integer,
    reset_on text NOT NULL,
    state jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    origins jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT character_resources_current_check CHECK ((current >= 0)),
    CONSTRAINT character_resources_maximum_override_check CHECK (((maximum_override IS NULL) OR (maximum_override >= 0))),
    CONSTRAINT character_resources_origins_array_check CHECK ((jsonb_typeof(origins) = 'array'::text)),
    CONSTRAINT character_resources_reset_on_check CHECK ((reset_on = ANY (ARRAY['short_rest'::text, 'long_rest'::text, 'dawn'::text, 'manual'::text]))),
    CONSTRAINT character_resources_state_object_check CHECK ((jsonb_typeof(state) = 'object'::text))
);


--
-- Name: character_resources_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.character_resources_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: character_resources_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.character_resources_id_seq OWNED BY public.character_resources.id;


--
-- Name: character_spells; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.character_spells (
    id bigint NOT NULL,
    character_id bigint NOT NULL,
    character_class_id bigint,
    spell_id bigint,
    access_key text NOT NULL,
    name text NOT NULL,
    level integer,
    roles text[] DEFAULT '{}'::text[] NOT NULL,
    prepared boolean DEFAULT false NOT NULL,
    spellcasting_ability text,
    spellcasting_ability_override text,
    spell_save_dc integer,
    spell_attack_bonus integer,
    spell_save_dc_override integer,
    spell_attack_bonus_override integer,
    cast_at_level integer,
    state jsonb DEFAULT '{}'::jsonb NOT NULL,
    notes text,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    origins jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT character_spells_cast_at_level_check CHECK (((cast_at_level >= 1) AND (cast_at_level <= 9))),
    CONSTRAINT character_spells_casting_ability_check CHECK (((spellcasting_ability = ANY (ARRAY['str'::text, 'dex'::text, 'con'::text, 'int'::text, 'wis'::text, 'cha'::text])) AND (spellcasting_ability_override = ANY (ARRAY['str'::text, 'dex'::text, 'con'::text, 'int'::text, 'wis'::text, 'cha'::text])))),
    CONSTRAINT character_spells_casting_path_check CHECK ((num_nonnulls(character_class_id, spellcasting_ability) <= 1)),
    CONSTRAINT character_spells_origins_array_check CHECK ((jsonb_typeof(origins) = 'array'::text)),
    CONSTRAINT character_spells_state_object_check CHECK ((jsonb_typeof(state) = 'object'::text))
);


--
-- Name: character_spells_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.character_spells_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: character_spells_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.character_spells_id_seq OWNED BY public.character_spells.id;


--
-- Name: characters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.characters (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    name text NOT NULL,
    token_ink text NOT NULL,
    rules_version text NOT NULL,
    race_name text,
    subrace_name text,
    maximum_hit_points integer,
    current_hit_points integer,
    temporary_hit_points integer DEFAULT 0 NOT NULL,
    overrides jsonb DEFAULT '{}'::jsonb NOT NULL,
    lock_version integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL,
    race_id bigint,
    subrace_id bigint,
    background_id bigint,
    background_name text,
    experience_points integer,
    alignment text,
    strength integer,
    dexterity integer,
    constitution integer,
    intelligence integer,
    wisdom integer,
    charisma integer,
    death_save_successes integer DEFAULT 0 NOT NULL,
    death_save_failures integer DEFAULT 0 NOT NULL,
    inspiration boolean DEFAULT false NOT NULL,
    copper_pieces integer DEFAULT 0 NOT NULL,
    silver_pieces integer DEFAULT 0 NOT NULL,
    electrum_pieces integer DEFAULT 0 NOT NULL,
    gold_pieces integer DEFAULT 0 NOT NULL,
    platinum_pieces integer DEFAULT 0 NOT NULL,
    profile jsonb DEFAULT '{}'::jsonb NOT NULL,
    notes text,
    CONSTRAINT characters_alignment_check CHECK ((alignment = ANY (ARRAY['lawful_good'::text, 'neutral_good'::text, 'chaotic_good'::text, 'lawful_neutral'::text, 'neutral'::text, 'chaotic_neutral'::text, 'lawful_evil'::text, 'neutral_evil'::text, 'chaotic_evil'::text]))),
    CONSTRAINT characters_current_hp_check CHECK (((current_hit_points IS NULL) OR (current_hit_points >= 0))),
    CONSTRAINT characters_death_saves_check CHECK (((death_save_successes >= 0) AND (death_save_successes <= 3) AND (death_save_failures >= 0) AND (death_save_failures <= 3))),
    CONSTRAINT characters_lock_version_check CHECK ((lock_version >= 0)),
    CONSTRAINT characters_maximum_hp_check CHECK (((maximum_hit_points IS NULL) OR (maximum_hit_points >= 0))),
    CONSTRAINT characters_overrides_object_check CHECK ((jsonb_typeof(overrides) = 'object'::text)),
    CONSTRAINT characters_profile_object_check CHECK ((jsonb_typeof(profile) = 'object'::text)),
    CONSTRAINT characters_temporary_hp_check CHECK ((temporary_hit_points >= 0)),
    CONSTRAINT characters_token_ink_check CHECK (((char_length(token_ink) = 7) AND (token_ink ~ '^#[0-9A-Fa-f]{6}$'::text)))
);


--
-- Name: characters_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.characters_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: characters_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.characters_id_seq OWNED BY public.characters.id;


--
-- Name: content_sources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.content_sources (
    id bigint NOT NULL,
    reference_key uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    source_type text NOT NULL,
    owner_user_id bigint,
    visibility text DEFAULT 'private'::text NOT NULL,
    rules_version text,
    upstream_repository text,
    upstream_revision text,
    imported_at timestamp with time zone,
    CONSTRAINT content_sources_type_and_owner CHECK ((((source_type = 'homebrew'::text) AND (owner_user_id IS NOT NULL)) OR ((source_type = ANY (ARRAY['official'::text, 'third_party'::text])) AND (owner_user_id IS NULL)))),
    CONSTRAINT content_sources_visibility CHECK ((visibility = ANY (ARRAY['private'::text, 'public'::text])))
);


--
-- Name: content_sources_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.content_sources ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.content_sources_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    version character varying NOT NULL
);


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    token_digest text NOT NULL,
    expires_at timestamp(6) with time zone,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL
);


--
-- Name: sessions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sessions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sessions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sessions_id_seq OWNED BY public.sessions.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    email text NOT NULL,
    password_digest text NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    updated_at timestamp(6) with time zone NOT NULL
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: character_actions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_actions ALTER COLUMN id SET DEFAULT nextval('public.character_actions_id_seq'::regclass);


--
-- Name: character_classes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_classes ALTER COLUMN id SET DEFAULT nextval('public.character_classes_id_seq'::regclass);


--
-- Name: character_drafts id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_drafts ALTER COLUMN id SET DEFAULT nextval('public.character_drafts_id_seq'::regclass);


--
-- Name: character_effects id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_effects ALTER COLUMN id SET DEFAULT nextval('public.character_effects_id_seq'::regclass);


--
-- Name: character_features id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_features ALTER COLUMN id SET DEFAULT nextval('public.character_features_id_seq'::regclass);


--
-- Name: character_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_items ALTER COLUMN id SET DEFAULT nextval('public.character_items_id_seq'::regclass);


--
-- Name: character_languages id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_languages ALTER COLUMN id SET DEFAULT nextval('public.character_languages_id_seq'::regclass);


--
-- Name: character_proficiencies id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_proficiencies ALTER COLUMN id SET DEFAULT nextval('public.character_proficiencies_id_seq'::regclass);


--
-- Name: character_resources id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_resources ALTER COLUMN id SET DEFAULT nextval('public.character_resources_id_seq'::regclass);


--
-- Name: character_spells id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_spells ALTER COLUMN id SET DEFAULT nextval('public.character_spells_id_seq'::regclass);


--
-- Name: characters id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.characters ALTER COLUMN id SET DEFAULT nextval('public.characters_id_seq'::regclass);


--
-- Name: sessions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions ALTER COLUMN id SET DEFAULT nextval('public.sessions_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: ar_internal_metadata ar_internal_metadata_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ar_internal_metadata
    ADD CONSTRAINT ar_internal_metadata_pkey PRIMARY KEY (key);


--
-- Name: character_actions character_actions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_actions
    ADD CONSTRAINT character_actions_pkey PRIMARY KEY (id);


--
-- Name: character_classes character_classes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_classes
    ADD CONSTRAINT character_classes_pkey PRIMARY KEY (id);


--
-- Name: character_drafts character_drafts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_drafts
    ADD CONSTRAINT character_drafts_pkey PRIMARY KEY (id);


--
-- Name: character_effects character_effects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_effects
    ADD CONSTRAINT character_effects_pkey PRIMARY KEY (id);


--
-- Name: character_features character_features_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_features
    ADD CONSTRAINT character_features_pkey PRIMARY KEY (id);


--
-- Name: character_items character_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_items
    ADD CONSTRAINT character_items_pkey PRIMARY KEY (id);


--
-- Name: character_languages character_languages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_languages
    ADD CONSTRAINT character_languages_pkey PRIMARY KEY (id);


--
-- Name: character_proficiencies character_proficiencies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_proficiencies
    ADD CONSTRAINT character_proficiencies_pkey PRIMARY KEY (id);


--
-- Name: character_resources character_resources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_resources
    ADD CONSTRAINT character_resources_pkey PRIMARY KEY (id);


--
-- Name: character_spells character_spells_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_spells
    ADD CONSTRAINT character_spells_pkey PRIMARY KEY (id);


--
-- Name: characters characters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_pkey PRIMARY KEY (id);


--
-- Name: content_sources content_sources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_sources
    ADD CONSTRAINT content_sources_pkey PRIMARY KEY (id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: character_effects_one_concentration; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX character_effects_one_concentration ON public.character_effects USING btree (character_id) WHERE is_concentration;


--
-- Name: idx_on_character_id_character_class_id_key_6ae544b517; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_on_character_id_character_class_id_key_6ae544b517 ON public.character_resources USING btree (character_id, character_class_id, key) NULLS NOT DISTINCT;


--
-- Name: idx_on_character_id_proficiency_id_01d8b43b4b; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_on_character_id_proficiency_id_01d8b43b4b ON public.character_proficiencies USING btree (character_id, proficiency_id);


--
-- Name: index_character_actions_on_character_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_actions_on_character_id ON public.character_actions USING btree (character_id);


--
-- Name: index_character_classes_on_character_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_classes_on_character_id_and_id ON public.character_classes USING btree (character_id, id);


--
-- Name: index_character_classes_on_character_id_and_position; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_classes_on_character_id_and_position ON public.character_classes USING btree (character_id, "position");


--
-- Name: index_character_classes_on_class_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_classes_on_class_id ON public.character_classes USING btree (class_id);


--
-- Name: index_character_classes_on_subclass_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_classes_on_subclass_id ON public.character_classes USING btree (subclass_id);


--
-- Name: index_character_drafts_on_character_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_drafts_on_character_id ON public.character_drafts USING btree (character_id);


--
-- Name: index_character_drafts_on_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_drafts_on_user_id ON public.character_drafts USING btree (user_id);


--
-- Name: index_character_effects_on_character_id_and_effect_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_effects_on_character_id_and_effect_key ON public.character_effects USING btree (character_id, effect_key);


--
-- Name: index_character_effects_on_condition_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_effects_on_condition_id ON public.character_effects USING btree (condition_id);


--
-- Name: index_character_effects_on_source_actor_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_effects_on_source_actor_key ON public.character_effects USING btree (source_actor_key) WHERE (source_actor_key IS NOT NULL);


--
-- Name: index_character_effects_on_source_character_feature_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_effects_on_source_character_feature_id ON public.character_effects USING btree (source_character_feature_id);


--
-- Name: index_character_effects_on_source_character_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_effects_on_source_character_id ON public.character_effects USING btree (source_character_id);


--
-- Name: index_character_effects_on_source_character_item_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_effects_on_source_character_item_id ON public.character_effects USING btree (source_character_item_id);


--
-- Name: index_character_effects_on_source_character_spell_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_effects_on_source_character_spell_id ON public.character_effects USING btree (source_character_spell_id);


--
-- Name: index_character_effects_on_source_instance_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_effects_on_source_instance_key ON public.character_effects USING btree (source_instance_key) WHERE (source_instance_key IS NOT NULL);


--
-- Name: index_character_effects_on_source_monster_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_effects_on_source_monster_id ON public.character_effects USING btree (source_monster_id);


--
-- Name: index_character_features_on_character_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_features_on_character_id ON public.character_features USING btree (character_id);


--
-- Name: index_character_features_on_character_id_and_feature_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_features_on_character_id_and_feature_id ON public.character_features USING btree (character_id, feature_id) WHERE (feature_id IS NOT NULL);


--
-- Name: index_character_features_on_character_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_features_on_character_id_and_id ON public.character_features USING btree (character_id, id);


--
-- Name: index_character_features_on_character_id_and_trait_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_features_on_character_id_and_trait_id ON public.character_features USING btree (character_id, trait_id) WHERE (trait_id IS NOT NULL);


--
-- Name: index_character_features_on_feature_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_features_on_feature_id ON public.character_features USING btree (feature_id);


--
-- Name: index_character_features_on_trait_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_features_on_trait_id ON public.character_features USING btree (trait_id);


--
-- Name: index_character_items_on_character_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_items_on_character_id_and_id ON public.character_items USING btree (character_id, id);


--
-- Name: index_character_items_on_container_item_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_items_on_container_item_id ON public.character_items USING btree (container_item_id);


--
-- Name: index_character_items_on_equipment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_items_on_equipment_id ON public.character_items USING btree (equipment_id);


--
-- Name: index_character_languages_on_character_id_and_language_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_languages_on_character_id_and_language_id ON public.character_languages USING btree (character_id, language_id);


--
-- Name: index_character_languages_on_language_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_languages_on_language_id ON public.character_languages USING btree (language_id);


--
-- Name: index_character_proficiencies_on_proficiency_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_proficiencies_on_proficiency_id ON public.character_proficiencies USING btree (proficiency_id);


--
-- Name: index_character_resources_on_character_class_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_resources_on_character_class_id ON public.character_resources USING btree (character_class_id);


--
-- Name: index_character_spells_on_character_class_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_spells_on_character_class_id ON public.character_spells USING btree (character_class_id);


--
-- Name: index_character_spells_on_character_id_and_access_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_spells_on_character_id_and_access_key ON public.character_spells USING btree (character_id, access_key);


--
-- Name: index_character_spells_on_character_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_character_spells_on_character_id_and_id ON public.character_spells USING btree (character_id, id);


--
-- Name: index_character_spells_on_spell_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_character_spells_on_spell_id ON public.character_spells USING btree (spell_id);


--
-- Name: index_characters_on_background_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_characters_on_background_id ON public.characters USING btree (background_id);


--
-- Name: index_characters_on_race_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_characters_on_race_id ON public.characters USING btree (race_id);


--
-- Name: index_characters_on_subrace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_characters_on_subrace_id ON public.characters USING btree (subrace_id);


--
-- Name: index_characters_on_user_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_characters_on_user_id_and_id ON public.characters USING btree (user_id, id);


--
-- Name: index_content_sources_on_homebrew_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_content_sources_on_homebrew_owner ON public.content_sources USING btree (owner_user_id) WHERE (source_type = 'homebrew'::text);


--
-- Name: index_content_sources_on_owner_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_content_sources_on_owner_user_id ON public.content_sources USING btree (owner_user_id);


--
-- Name: index_content_sources_on_reference_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_content_sources_on_reference_key ON public.content_sources USING btree (reference_key);


--
-- Name: index_sessions_on_token_digest; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_sessions_on_token_digest ON public.sessions USING btree (token_digest);


--
-- Name: index_sessions_on_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_sessions_on_user_id ON public.sessions USING btree (user_id);


--
-- Name: index_users_on_lower_email; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_users_on_lower_email ON public.users USING btree (lower(email));


--
-- Name: characters clear_character_effect_source_details; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER clear_character_effect_source_details BEFORE DELETE ON public.characters FOR EACH ROW EXECUTE FUNCTION public.clear_character_effect_source_details();


--
-- Name: character_effects character_effects_source_feature_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_effects
    ADD CONSTRAINT character_effects_source_feature_fk FOREIGN KEY (source_character_id, source_character_feature_id) REFERENCES public.character_features(character_id, id) ON DELETE SET NULL (source_character_feature_id);


--
-- Name: character_effects character_effects_source_item_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_effects
    ADD CONSTRAINT character_effects_source_item_fk FOREIGN KEY (source_character_id, source_character_item_id) REFERENCES public.character_items(character_id, id) ON DELETE SET NULL (source_character_item_id);


--
-- Name: character_effects character_effects_source_spell_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_effects
    ADD CONSTRAINT character_effects_source_spell_fk FOREIGN KEY (source_character_id, source_character_spell_id) REFERENCES public.character_spells(character_id, id) ON DELETE SET NULL (source_character_spell_id);


--
-- Name: character_classes fk_rails_0f31415874; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_classes
    ADD CONSTRAINT fk_rails_0f31415874 FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- Name: character_items fk_rails_2f7816bc0c; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_items
    ADD CONSTRAINT fk_rails_2f7816bc0c FOREIGN KEY (character_id, container_item_id) REFERENCES public.character_items(character_id, id) ON DELETE RESTRICT;


--
-- Name: character_resources fk_rails_4d3f3d44f5; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_resources
    ADD CONSTRAINT fk_rails_4d3f3d44f5 FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- Name: character_proficiencies fk_rails_500747dfe2; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_proficiencies
    ADD CONSTRAINT fk_rails_500747dfe2 FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- Name: character_features fk_rails_5344752ca8; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_features
    ADD CONSTRAINT fk_rails_5344752ca8 FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- Name: characters fk_rails_53a8ea746c; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT fk_rails_53a8ea746c FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: character_drafts fk_rails_74c8074da1; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_drafts
    ADD CONSTRAINT fk_rails_74c8074da1 FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: sessions fk_rails_758836b4f0; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT fk_rails_758836b4f0 FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: character_effects fk_rails_90fdb6fac5; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_effects
    ADD CONSTRAINT fk_rails_90fdb6fac5 FOREIGN KEY (source_character_id) REFERENCES public.characters(id) ON DELETE SET NULL;


--
-- Name: character_languages fk_rails_9c28cd1d09; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_languages
    ADD CONSTRAINT fk_rails_9c28cd1d09 FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- Name: character_spells fk_rails_ac85acedd8; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_spells
    ADD CONSTRAINT fk_rails_ac85acedd8 FOREIGN KEY (character_id, character_class_id) REFERENCES public.character_classes(character_id, id) ON DELETE CASCADE;


--
-- Name: character_effects fk_rails_b8ed76264e; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_effects
    ADD CONSTRAINT fk_rails_b8ed76264e FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- Name: character_actions fk_rails_b9c6c5ba56; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_actions
    ADD CONSTRAINT fk_rails_b9c6c5ba56 FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- Name: character_items fk_rails_c1dafae0c9; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_items
    ADD CONSTRAINT fk_rails_c1dafae0c9 FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- Name: content_sources fk_rails_d0b6dfc305; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_sources
    ADD CONSTRAINT fk_rails_d0b6dfc305 FOREIGN KEY (owner_user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: character_drafts fk_rails_d87fc2b72b; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_drafts
    ADD CONSTRAINT fk_rails_d87fc2b72b FOREIGN KEY (user_id, character_id) REFERENCES public.characters(user_id, id) ON DELETE CASCADE;


--
-- Name: character_resources fk_rails_f9930c6a7a; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_resources
    ADD CONSTRAINT fk_rails_f9930c6a7a FOREIGN KEY (character_id, character_class_id) REFERENCES public.character_classes(character_id, id) ON DELETE CASCADE;


--
-- Name: character_spells fk_rails_ff90588878; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.character_spells
    ADD CONSTRAINT fk_rails_ff90588878 FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

SET search_path TO "$user", public;

INSERT INTO "schema_migrations" (version) VALUES
('20261217090000'),
('20261216090800'),
('20261216090700'),
('20261216090600'),
('20261216090500'),
('20261216090400'),
('20261216090300'),
('20261216090200'),
('20261216090100'),
('20261216090000'),
('20260922015721'),
('20260917222705'),
('20260917222002'),
('20260917222001'),
('20260917221717'),
('20260917220950'),
('20260917214104'),
('20260915114041'),
('20260915112126');

