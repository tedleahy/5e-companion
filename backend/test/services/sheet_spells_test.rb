require "test_helper"

class SheetSpellsTest < ActiveSupport::TestCase
  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @alarra = Character.find_by!(name: "Alarra Vane")
    @vesper = Character.find_by!(name: "Vesper Quill")
  end

  test "grouping, ordering, custom spells and castable prepared flag follow the contract" do
    character = Character.find_by!(name: "Kethra Ironsong")
    cleric_catalog = CatalogClass.find_by!(external_key: "cleric")
    cleric = character.character_classes.create!(name: "Cleric", level: 3, position: 1, catalog_class: cleric_catalog)

    aid = Spell.find_by!(external_key: "aid")
    bless = Spell.find_by!(external_key: "bless")
    guidance = Spell.find_by!(external_key: "guidance")

    custom_first = character.character_spells.create!(name: "Arcane spark", level: nil, access_key: "custom:1", prepared: true)
    custom_second = character.character_spells.create!(name: "Arcane spark", level: nil, access_key: "custom:2", prepared: false)
    character.character_spells.create!(name: "Zebra charm", level: 1, access_key: "custom:z", prepared: true)
    character.character_spells.create!(name: aid.name, spell: aid, character_class: cleric,
      access_key: "cleric:aid", prepared: false, roles: [])
    character.character_spells.create!(name: bless.name, spell: bless, character_class: cleric,
      access_key: "cleric:bless", prepared: false, roles: [ "always_prepared" ])
    character.character_spells.create!(name: guidance.name, spell: guidance, character_class: cleric,
      access_key: "cleric:guidance:1", prepared: true)
    second_guidance = character.character_spells.create!(name: guidance.name, spell: guidance,
      access_key: "feat:guidance:2", prepared: true, spellcasting_ability: "wis")

    rows = spells_for(character.reload)
    expected_order = [
      [ "Guidance", 0 ],
      [ "Bless", 1 ],
      [ "Zebra charm", 1 ],
      [ "Aid", 2 ],
      [ "Arcane spark", nil ],
      [ "Arcane spark", nil ],
    ]

    assert_equal expected_order, rows.map { |row| [ row[:name], row[:level] ] }

    assert_equal [ second_guidance.id.to_s ], rows.first[:paths].last(1).pluck(:id)

    assert_equal 2, rows.first[:paths].size

    # Always-prepared spells report prepared: true even when the database prepared column is false.
    assert_equal true, rows[1][:paths].first[:prepared]

    assert_equal false, rows[3][:paths].first[:prepared]

    assert_nil rows[4][:summary]

    assert_equal [ custom_first.id.to_s, custom_second.id.to_s ],
      rows.last(2).map { |row| row[:paths].first[:id] }
  end

  test "spell marks reflect concentration, multi-path counts, always-prepared labels and non-class origins" do
    # Concentrating on an always-prepared domain spell shows Active before Domain.
    bless = @alarra.character_spells.find_by!(name: "Bless")
    @alarra.character_effects.create!(effect_key: "bless", name: "Bless", is_concentration: true,
      source_instance_key: SecureRandom.uuid, source_kind: "character_spell",
      source_character: @alarra, source_character_spell: bless)
    bless_row = spell_row(@alarra.reload, "Bless")
    expected_bless_marks = [
      { label: "Active", tone: "conc" },
      { label: "Domain", tone: "ok" },
    ]

    assert_equal expected_bless_marks, bless_row[:marks]

    # Concentrating on a second path of a multi-path spell adds Active before the path count.
    ring_cure = @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 2)
    @brenna.character_effects.find_by!(is_concentration: true).update!(source_character_spell: ring_cure)
    cure_marks = spell_row(@brenna.reload, "Cure wounds")[:marks]
    expected_cure_marks = [
      { label: "Active", tone: "conc" },
      { label: "2 paths", tone: "ok" },
    ]

    assert_equal expected_cure_marks, cure_marks

    # Always-prepared non-class grants keep their origin mark when present and fall back to Always prepared.
    kethra = Character.find_by!(name: "Kethra Ironsong")
    barkskin = Spell.find_by!(external_key: "barkskin")
    bare_always = kethra.character_spells.create!(name: barkskin.name, spell: barkskin,
      access_key: "test:bare-always", roles: [ "always_prepared" ])

    assert_equal [ { label: "Always prepared", tone: "ok" } ],
      spell_row(kethra.reload, barkskin.name)[:marks]

    bare_always.destroy!

    # Always-prepared class grants pick Circle for druid, Oath for paladin, and Always prepared otherwise.
    { "druid" => "Circle", "paladin" => "Oath", "bard" => "Always prepared" }.each do |class_key, label|
      klass = kethra.character_classes.create!(name: class_key.capitalize, level: 3, position: 5,
        catalog_class: CatalogClass.find_by!(external_key: class_key))
      grant = kethra.character_spells.create!(name: barkskin.name, spell: barkskin, character_class: klass,
        access_key: "test:#{class_key}", roles: [ "always_prepared" ])
      row = spell_row(kethra.reload, barkskin.name)

      assert_equal [ { label: label, tone: "ok" } ], row[:marks], class_key

      grant.destroy!
      klass.destroy!
    end

    # Single non-class origins map to their source mark; manual origins and rituals add none.
    origin_cases = {
      "feat" => [ { label: "Feat", tone: "ok" } ],
      "feature" => [ { label: "Feature", tone: "ok" } ],
      "race" => [ { label: "Trait", tone: "ok" } ],
      "subrace" => [ { label: "Trait", tone: "ok" } ],
      "item" => [ { label: "Item", tone: "ok" } ],
      "manual" => [],
    }
    origin_cases.each do |kind, expected_marks|
      source = kind == "manual" ? nil : { "content_type" => kind, "source_key" => SrdImporter::SOURCE_KEY,
        "external_key" => "test-#{kind}", "name" => "Test #{kind}", }
      origins = [ { "kind" => kind, "grant_key" => "test:#{kind}:1", "source" => source }.compact ]
      grant = kethra.character_spells.create!(name: barkskin.name, spell: barkskin, access_key: "test:origin:#{kind}",
        prepared: true, origins: origins)
      row = spell_row(kethra.reload, barkskin.name)

      assert_equal expected_marks, row[:marks], kind

      grant.destroy!
    end

    # Ritual spells carry no ritual mark.
    rituals = spells_for(@vesper).select { |row| %w[Comprehend\ languages Detect\ magic Find\ familiar Identify].include?(row[:name]) }

    assert_equal [ [], [], [], [] ], rituals.pluck(:marks)
  end

  test "single-level summary formula handles precedence, units, unknown DC, healing and excluded damage" do
    character = Character.find_by!(name: "Kethra Ironsong")
    unlinked_class = character.character_classes.first
    wizard = @vesper.character_classes.find_by!(name: "Wizard")

    # Unknown save DC omits the number instead of trailing whitespace.
    charm = Spell.find_by!(external_key: "charm-person")
    character.character_spells.create!(name: charm.name, spell: charm, character_class: unlinked_class,
      access_key: "test:charm", prepared: true)
    charm_row = spell_row(character.reload, "Charm person")

    assert_equal "Action, 30 ft, Wis save", charm_row[:summary]

    # False life shows temporary hit points; Regenerate shows healing over duration; Until dispelled and Special lowercase.
    extra_keys = %w[false-life regenerate continual-flame wish branding-smite divine-favor dimension-door sleep
      prismatic-spray ice-storm flame-strike meteor-swarm]
    extra_keys.each do |key|
      spell = Spell.find_by!(external_key: key)
      @vesper.character_spells.create!(name: spell.name, spell: spell, character_class: wizard,
        access_key: "test:#{key}", prepared: true)
    end
    rows = spells_for(@vesper.reload).index_by { |row| row[:name] }
    expected_summaries = {
      "False life" => "Action, self, gives 1d4+4 temporary hit points",
      "Regenerate" => "1 minute, touch, heals 4d8+15",
      "Continual flame" => "Action, touch, until dispelled",
      "Wish" => "Action, self",
      "Branding smite" => "Bonus action, self, concentration",
      "Divine favor" => "Bonus action, self, concentration",
      "Dimension door" => "Action, 500 ft",
      "Sleep" => "Action, 90 ft, 1 minute",
      "Prismatic spray" => "Action, self, Dex save 14",
      "Ice storm" => "Action, 300 ft, Dex save 14, 2d8 bludgeoning + 4d6 cold",
      "Flame strike" => "Action, 60 ft, Dex save 14, 4d6 fire + 4d6 radiant",
      "Meteor swarm" => "Action, 1 mile, Dex save 14, 20d6 fire + 20d6 bludgeoning",
    }

    assert_equal expected_summaries, expected_summaries.keys.index_with { |name| rows.fetch(name)[:summary] }
  end

  test "upcast Pact magic damage scales without an upcast note and ring-only MOD spells omit unknown numbers" do
    warlock = @brenna.character_classes.first
    burning = Spell.find_by!(external_key: "burning-hands")
    @brenna.character_spells.create!(name: burning.name, spell: burning, character_class: warlock,
      access_key: "test:burning", prepared: true)
    row = spell_row(@brenna.reload, "Burning hands")

    assert_equal "Action, self, Dex save 15, 5d6 fire", row[:summary]

    # Removing Magic initiate leaves Cure wounds cast only from the ring, whose modifier is unknown.
    @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 1).destroy!
    ring_cure = spell_row(@brenna.reload, "Cure wounds")

    assert_equal "Action, touch", ring_cure[:summary]

    assert_equal [ { label: "Item", tone: "ok" } ], ring_cure[:marks]
  end

  test "multi-path spells explain differing active levels and fall back to one formula when levels match" do
    warlock = @brenna.character_classes.first
    hold = Spell.find_by!(external_key: "hold-person")
    @brenna.character_spells.create!(name: hold.name, spell: hold, character_class: warlock,
      access_key: "test:hold:pact", prepared: true)
    @brenna.character_spells.create!(name: hold.name, spell: hold,
      access_key: "test:hold:ring", prepared: true, cast_at_level: 2, spell_save_dc: 15,
      origins: [ { "kind" => "item", "grant_key" => "test:hold:ring",
        "source" => { "content_type" => "equipment", "source_key" => SrdImporter::SOURCE_KEY,
          "external_key" => "magic-items/ring-of-spell-storing", "name" => "Ring of spell storing", }, } ])
    hold_row = spell_row(@brenna.reload, "Hold person")

    assert_equal "Action, 60 ft, concentration. Cast at 3rd by Pact magic, at 2nd from the ring.", hold_row[:summary]

    # When two ready paths cast at the same level, the regular formula runs on the oldest ready path.
    cure_ring = @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 2)
    cure_ring.update!(cast_at_level: 1)
    cure_row = spell_row(@brenna.reload, "Cure wounds")

    assert_equal "Action, touch, heals 1d8+1", cure_row[:summary]

    assert_equal [ { label: "2 paths", tone: "ok" } ], cure_row[:marks]

    # An unprepared path at a different level does not trigger the multi-path sentence when only one path is ready.
    cure_ring.update!(cast_at_level: 2)
    @brenna.character_spells.find_by!(name: "Cure wounds", cast_at_level: 1).update!(prepared: false)
    ready_only = spell_row(@brenna.reload, "Cure wounds")

    assert_equal "Action, touch", ready_only[:summary]

    # When no path is ready, differing levels still fall back across all paths.
    cure_ring.update!(prepared: false)
    all_unprepared = spell_row(@brenna.reload, "Cure wounds")

    assert_equal "Action, touch. Cast at 1st by the feat, at 2nd from the ring.", all_unprepared[:summary]

    # Class, trait, feature, item without "of" and manual multi-path labels format cleanly too.
    cure_spell = Spell.find_by!(external_key: "cure-wounds")
    extra_paths = [
      [ 3, "item", "equipment", "magic-items/wand-of-magic-missiles", "Wand of healing", { spell_save_dc: 15 } ],
      [ 4, "item", "equipment", "magic-items/spell-scroll", "Spell scroll", { spell_save_dc: 15 } ],
      [ 5, "race", "race", "human", "Human", { spellcasting_ability: "wis" } ],
      [ 6, "feature", "feature", "disciple-of-life", "Disciple of life", { spellcasting_ability: "wis" } ],
      [ 7, nil, nil, nil, nil, {} ],
    ]
    extra_paths.each do |level, kind, content_type, external_key, name, attrs|
      origins = if kind
        [ { "kind" => kind, "grant_key" => "test:cure:#{level}",
          "source" => { "content_type" => content_type, "source_key" => SrdImporter::SOURCE_KEY,
            "external_key" => external_key, "name" => name, }, } ]
      else
        []
      end
      @alarra.character_spells.create!(name: cure_spell.name, spell: cure_spell,
        access_key: "test:cure:#{level}", prepared: true, cast_at_level: level, origins: origins, **attrs)
    end
    alarra_cure = spell_row(@alarra.reload, "Cure wounds")
    expected_multi = "Action, touch. Cast at 1st by Cleric, at 3rd from the wand, at 4th from the spell scroll, " \
      "at 5th by the trait, at 6th by the feature, at 7th by a manual path."

    assert_equal expected_multi, alarra_cure[:summary]

    assert_equal [ { label: "6 paths", tone: "ok" } ], alarra_cure[:marks]

    # Adding a ready newer path on a cantrip after an unprepared older path uses the ready path's DC.
    sacred = @brenna.character_spells.find_by!(name: "Sacred flame")
    sacred.update!(prepared: false)
    @brenna.character_spells.create!(name: "Sacred flame", spell: sacred.spell, character_class: warlock,
      access_key: "test:sacred:warlock", prepared: true)
    sacred_row = spell_row(@brenna.reload, "Sacred flame")

    assert_equal "Action, 60 ft, Dex save 15, 2d8 radiant", sacred_row[:summary]
  end

  private

  def spells_for(character)
    SheetSpells.new(CharacterSheet.new(character)).spells
  end

  def spell_row(character, name)
    spells_for(character).find { |row| row[:name] == name }
  end
end
