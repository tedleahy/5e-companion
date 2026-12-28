require "test_helper"

class SrdImporterTest < ActiveSupport::TestCase
  setup do
    @dir = Pathname(Dir.mktmpdir)
    FileUtils.cp_r(Rails.root.join("../srd-json-files/."), @dir)
  end

  teardown { FileUtils.remove_entry(@dir) }

  def edit(file)
    path = @dir.join("5e-SRD-#{file}.json")
    rows = JSON.parse(path.read)
    yield rows
    path.write(JSON.generate(rows))
  end

  def import
    @source = SrdImporter.new(@dir).call
  end

  def record(model, key)
    model.find_by!(content_source: @source, external_key: key)
  end

  test "imports all five Other proficiencies as tools" do
    import
    %w[thieves-tools navigators-tools disguise-kit herbalism-kit poisoners-kit].each do |key|
      assert_equal "tool", record(Proficiency, key).category, key
    end
  end

  test "imports the twelve catalogs and resolves forward references" do
    edit("Traits", &:reverse!)
    edit("Features", &:reverse!)
    assert_silent { import }

    models = [ CatalogClass, Subclass, Feature, Race, Subrace, Trait, Spell, Equipment, EquipmentCategory, Proficiency, Language, Condition ]
    assert_equal [ 12, 12, 407, 9, 4, 38, 319, 599, 39, 117, 16, 15 ], models.map { |m| m.where(content_source: @source).count }

    barbarian = record(CatalogClass, "barbarian")
    assert_equal 12, barbarian.hit_die

    assert_equal 20, barbarian.data["levels"].size

    assert_equal 2, barbarian.data.dig("levels", 0, "class_specific", "rage_count")

    refute barbarian.data["levels"].first.key?("features")

    assert_equal 1, record(Feature, "barbarian-unarmored-defense").source_position

    assert_equal "draconic-ancestry", record(Trait, "draconic-ancestry-black").parent_trait.external_key

    assert_equal "metamagic-1", record(Feature, "metamagic-quickened-spell").parent_feature.external_key

    assert_equal({ "con" => 2 }, record(Race, "dwarf").data["ability_bonuses"])

    assert_equal "dwarf", record(Subrace, "hill-dwarf").race.external_key

    assert_equal "Standard", record(Language, "common").language_type

    assert_equal [ "Humans" ], record(Language, "common").data["typical_speakers"]

    assert_equal "dex", record(Proficiency, "skill-stealth").ability

    assert_equal "wis", record(Proficiency, "saving-throw-wis").ability

    assert_equal "equipment/dagger", record(Proficiency, "daggers").equipment.external_key

    assert_equal "light-armor", record(Proficiency, "light-armor").equipment_category.external_key

    assert_equal({}, record(Proficiency, "light-armor").data)

    expected_description = <<~TEXT.chomp
      - A blinded creature can't see and automatically fails any ability check that requires sight.

      - Attack rolls against the creature have advantage, and the creature's attack rolls have disadvantage.
    TEXT

    assert_equal expected_description, record(Condition, "blinded").description

    fireball = record(Spell, "fireball")
    assert_equal 3, fireball.level

    assert_includes fireball.description, "\n\n"
  end

  test "grant sides preserve order and alternative prerequisites but index each spell once" do
    import
    land = record(Subclass, "land")
    assert_equal "druid", land.catalog_class.external_key

    assert_predicate land.data["levels"], :present?

    alternatives = land.data["spells"].select { |s| s.dig("spell", "external_key") == "spider-climb" }
    expected_prerequisites = [
      %w[druid-3 circle-of-the-land-forest],
      %w[druid-3 circle-of-the-land-mountain],
    ]

    assert_equal expected_prerequisites, alternatives.map { |a| a["prerequisites"].pluck("external_key") }

    assert_equal 1, land.spells.where(external_key: "spider-climb").count

    assert_includes record(CatalogClass, "wizard").spells, record(Spell, "fireball")

    assert_equal 27, RaceTrait.count

    assert_equal 7, SubraceTrait.count

    expected_dwarf_traits = %w[
      darkvision
      dwarven-resilience
      stonecunning
      dwarven-combat-training
      tool-proficiency
    ]

    assert_equal expected_dwarf_traits, record(Race, "dwarf").traits.pluck(:external_key)

    assert_equal 4, record(Equipment, "equipment/dagger").categories.count

    assert_equal 915, EquipmentCategoryMember.count
  end

  test "normalizes embedded rules and enriches weapon properties" do
    import
    [ CatalogClass, Subclass, Feature, Race, Subrace, Trait, Spell, Equipment ].each do |model|
      refute model.where("(data - 'image')::text LIKE '%/api/2014/%'").exists?, model.name
    end
    pack = record(Equipment, "equipment/explorers-pack")
    expected_item = {
      "source_key" => @source.reference_key,
      "content_type" => "equipment",
      "external_key" => "equipment/backpack",
      "name" => "Backpack",
    }

    assert_equal expected_item, pack.data.dig("contents", 0, "item")

    assert_equal "magic-items/weapon-1", record(Equipment, "magic-items/weapon").data.dig("variants", 0, "external_key")

    assert_predicate record(Equipment, "equipment/crossbow-heavy").data["image"], :present?

    assert_equal "/api/2014/magic-items/potion-of-resistance-fire.png",
      record(Equipment, "magic-items/potion-of-resistance-fire").data["image"]

    dagger = record(Equipment, "equipment/dagger").data
    refute dagger.key?("category_range")

    assert_equal %w[finesse light thrown], dagger["properties"].pluck("key")

    assert_includes dagger["properties"].first["description"], "finesse"

    assert_equal 60, dagger.dig("throw_range", "long")
  end

  test "names use sentence case, proper nouns, colon starts and unit abbreviations" do
    edit("Spells") { |rows| rows.first["name"] = "Arms of Hadar: Speak Deep Speech (30 ft.)" }
    import
    assert_equal "Arms of Hadar: Speak Deep Speech (30 ft)", record(Spell, "acid-arrow").name

    assert_equal "Eldritch invocation: Devil's sight", record(Feature, "eldritch-invocation-devils-sight").name

    assert_equal "Dark One's own luck", record(Feature, "dark-ones-own-luck").name
  end

  test "language names stay capitalized only when they name languages" do
    import
    assert_equal "Giant", record(Language, "giant").name

    assert_equal "Common", record(Race, "dwarf").data.dig("languages", 0, "name")

    assert_equal "Half-orc", record(Race, "half-orc").name

    assert_equal "Conjure celestial", record(Spell, "conjure-celestial").name

    assert_equal "Clothes, common", record(Equipment, "equipment/clothes-common").name

    assert_equal "Belt of hill giant strength", record(Equipment, "magic-items/belt-of-giant-strength-hill").name
  end

  test "corrects omitted Land grants and the selectable Twinned spell" do
    import
    grants = Feature.where(is_automatic: true, source_position: nil).order(:level)
    expected_grants = %w[
      circle-of-the-land
      circle-spells-1
      circle-spells-2
      circle-spells-3
      circle-spells-4
    ]

    assert_equal expected_grants, grants.pluck(:external_key)

    assert_equal [ 2, 3, 5, 7, 9 ], grants.pluck(:level)

    assert_equal [ record(Subclass, "land").id ], grants.distinct.reorder(nil).pluck(:subclass_id)

    twinned = record(Feature, "metamagic-twinned-spell")
    refute twinned.is_automatic

    assert_equal "metamagic-1", twinned.parent_feature.external_key
  end

  test "corrects spell mechanics while preserving non-attack damage" do
    import
    rules = ->(key) { record(Spell, key).data }
    refute rules.call("aid").key?("heal_at_slot_level")

    assert_equal (2..9).to_h { |i| [ i.to_s, ((i - 1) * 5).to_s ] }, rules.call("aid")["hit_point_maximum_at_slot_level"]

    assert_equal "ranged", rules.call("scorching-ray")["attack_type"]

    %w[sanctuary spirit-guardians flaming-sphere].zip(%w[wis wis dex]).each do |key, ability|
      assert_equal ability, rules.call(key).dig("dc", "dc_type", "external_key")
    end
    assert_equal (3..9).to_h { |i| [ i.to_s, "#{i}d8" ] }, rules.call("spirit-guardians").dig("damage", "damage_at_slot_level")

    %w[dream control-water].each do |key|
      assert rules.call(key).values_at("damage", "dc").all?
    end
  end

  test "fixture summaries, feature actions and continuing attacks" do
    import
    assert_equal %w[arcane-sword flaming-sphere heat-metal moonbeam spiritual-weapon], Spell.where(attacks_after_casting: true).order(:external_key).pluck(:external_key)

    assert_equal "Sleeps one", record(Equipment, "equipment/bedroll").summary

    assert_equal "Advantage against poison, resistance to it", record(Trait, "dwarven-resilience").summary

    assert_equal "Secret signs and slang", record(Feature, "thieves-cant").summary

    assert_equal "ignores cover", record(Spell, "sacred-flame").summary

    assert_nil record(Feature, "second-wind").summary

    assert_equal "bonus_action", SrdImporter::SUMMARIES.dig("feature", "second-wind", "action_type")
  end

  test "refresh locks the source, replaces links and rules and retires once before revival" do
    other = ContentSource.create!(source_type: "third_party", name: "Other")
    foreign = Language.create!(content_source: other, external_key: "common", name: "Custom", language_type: "Standard")
    sql = []
    ActiveSupport::Notifications.subscribed(->(event) { sql << event.payload[:sql] }, "sql.active_record") { import }
    assert sql.any? { |s| s.match?(/content_sources.*FOR UPDATE/) }

    revision = @source.upstream_revision
    assert_predicate revision, :present?

    assert_predicate @source.imported_at, :present?

    saved = character_features(:one)
    wind = record(Feature, "second-wind")
    saved.update!(feature: wind, name: "Catch my breath")
    edit("Features") { |rows| rows.find { |r| r["index"] == "second-wind" }["name"] = "New Wind" }
    common = record(Language, "common")
    spell = record(Spell, "fireball")
    spell.update!(data: { stale: true })
    removed = nil
    edit("Languages") { |rows| removed = rows.shift }
    edit("Spells") { |rows| rows.find { |r| r["index"] == "fireball" }["classes"] = [] }
    import
    refute_equal revision, @source.upstream_revision

    assert_equal "Catch my breath", saved.reload.name

    assert_equal wind.id, saved.feature_id

    assert_equal "New wind", saved.feature.name

    assert_empty spell.reload.catalog_classes

    refute spell.data.key?("stale")

    retired = common.reload.retired_at
    assert_predicate retired, :present?

    import
    assert_equal retired, common.reload.retired_at

    edit("Languages") { |rows| rows << removed }
    import
    assert_nil common.reload.retired_at

    assert_equal "Custom", foreign.reload.name

    assert_nil foreign.retired_at
  end

  test "a condition missing from a refresh is retired and returns as the same row" do
    import
    prone = record(Condition, "prone")
    removed = nil
    edit("Conditions") { |rows| removed = rows.delete_at(rows.index { |row| row["index"] == "prone" }) }
    import

    assert_not_includes Condition.active, prone

    edit("Conditions") { |rows| rows << removed }
    import

    assert_includes Condition.active, prone
  end

  test "links to another source's content survive a refresh and the class's retirement" do
    import
    other = ContentSource.create!(source_type: "third_party", name: "Other")
    custom = { content_source: other, external_key: "custom", name: "Custom" }
    hex = Spell.create!(**custom, level: 1, school: "enchantment")
    trait = Trait.create!(**custom)
    item = Equipment.create!(**custom)
    witch = CatalogClass.create!(**custom, hit_die: 8)
    coven = Subclass.create!(**custom, catalog_class: witch)
    moth = Race.create!(**custom, walking_speed: 30, size: "small")
    moon_moth = Subrace.create!(**custom, race: moth)
    category = EquipmentCategory.create!(**custom)
    warlock = record(CatalogClass, "warlock")
    fiend = record(Subclass, "fiend")
    links = [
      ClassSpell.create!(catalog_class: warlock, spell: hex),
      SubclassSpell.create!(subclass: fiend, spell: hex),
      RaceTrait.create!(race: record(Race, "elf"), trait: trait, position: 9),
      SubraceTrait.create!(subrace: record(Subrace, "high-elf"), trait: trait, position: 9),
      EquipmentCategoryMember.create!(equipment_category: record(EquipmentCategory, "holy-symbols"), equipment: item),
      ClassSpell.create!(catalog_class: witch, spell: record(Spell, "fireball")),
      SubclassSpell.create!(subclass: coven, spell: record(Spell, "fireball")),
      RaceTrait.create!(race: moth, trait: record(Trait, "darkvision"), position: 0),
      SubraceTrait.create!(subrace: moon_moth, trait: record(Trait, "darkvision"), position: 0),
      EquipmentCategoryMember.create!(equipment_category: category, equipment: record(Equipment, "equipment/dagger")),
    ]
    import
    assert_nothing_raised { links.each(&:reload) }

    originals = %w[Classes Subclasses Levels Features Spells].to_h do |file|
      path = @dir.join("5e-SRD-#{file}.json")
      [ path, path.read ]
    end
    edit("Classes") { |rows| rows.reject! { |r| r["index"] == "warlock" } }
    %w[Subclasses Levels Features].each do |file|
      edit(file) { |rows| rows.reject! { |r| r.dig("class", "index") == "warlock" } }
    end
    edit("Spells") { |rows| rows.each { |r| r["classes"].reject! { |c| c["index"] == "warlock" } } }
    capture_io { import }
    [ warlock, fiend ].each do |row|
      assert_predicate row.reload.retired_at, :present?

      assert_equal [ hex ], row.spells.to_a
    end

    originals.each { |path, raw| path.write(raw) }
    import
    [ warlock, fiend ].each do |row|
      assert_nil row.reload.retired_at

      assert_equal row, record(row.class, row.external_key)

      assert_includes row.spells.reload, hex

      assert_operator row.spells.count, :>, 1
    end
    assert_nothing_raised { links.each(&:reload) }
  end

  {
    "Spells" => [ "damage", { "damage_at_slot_level" => { "2" => 4 } } ],
    "Equipment" => [ "range", { "normal" => "near" } ],
    "Levels" => [ "spellcasting", { "spell_slots_level_1" => "two" } ],
    "Races" => [ "ability_bonuses", [ { "ability_score" => { "index" => "luck" }, "bonus" => 2 } ] ],
    "Traits" => [ "proficiencies", [ { "index" => "daggers" } ] ],
  }.each do |file, (field, invalid)|
    test "rejects malformed #{file} rules" do
      edit(file) { |rows| rows.first[field] = invalid }
      assert_raises(ArgumentError) { import }
    end
  end

  test "structural errors and stale corrections abort" do
    edit("Features") { |rows| rows.find { |r| r["index"] == "circle-spells-1" }["level"] = 4 }
    assert_raises(ArgumentError) { import }

    edit("Features") { |rows| rows.find { |r| r["index"] == "circle-spells-1" }["level"] = 3 }
    edit("Spells") { |rows| rows.find { |r| r["index"] == "sanctuary" }["dc"] = {} }
    assert_raises(ArgumentError) { import }

    edit("Spells") { |rows| rows.find { |r| r["index"] == "sanctuary" }.delete("dc") }
    edit("Traits") { |rows| rows.first["parent"] = { "index" => "missing" } }
    assert_raises(KeyError) { import }

    edit("Traits") { |rows| rows.first.delete("parent") }
    edit("Classes") { |rows| rows << rows.first }
    assert_raises(ArgumentError) { import }

    edit("Classes") { |rows| rows.pop; rows.first["index"] = "" }
    assert_raises(ArgumentError) { import }

    file = @dir.join("5e-SRD-Classes.json")
    file.write("[")
    assert_raises(JSON::ParserError) { import }

    file.delete
    assert_raises(Errno::ENOENT) { import }

    assert_empty ContentSource.where(source_type: "official")
  end

  test "parent cycles roll back changes to an earlier revision" do
    import
    before = @source.reload.attributes
    edit("Classes") { |rows| rows.first["name"] = "Changed" }
    edit("Traits") do |rows|
      rows.first["parent"] = rows.second.slice("index")
      rows.second["parent"] = rows.first.slice("index")
    end
    assert_raises(ArgumentError) { import }

    assert_equal before, @source.reload.attributes

    assert_equal "Barbarian", record(CatalogClass, "barbarian").name
  end

  test "recoverable anomalies warn and commit" do
    edit("Equipment") { |rows| rows.reject! { |r| r["index"] == "bedroll" } }
    edit("Equipment-Categories") { |rows| rows.each { |r| r["equipment"].reject! { |e| e["index"] == "bedroll" } } }
    edit("Levels") { |rows| rows.first["features"].first["index"] = "missing" }
    edit("Races") { |rows| rows.find { |r| r["index"] == "dwarf" }["traits"].shift }
    edit("Traits") { |rows| rows.find { |r| r["index"] == "darkvision" }["races"] << { "index" => "kobold" } }
    edit("Proficiencies") { |rows| rows.first["type"] = "Mystery" }
    _, warnings = capture_io { import }
    [ "bedroll", "missing", "rage", "dwarf does not grant darkvision", "kobold does not grant darkvision", "Mystery" ].each { |word| assert_includes warnings, word }

    assert_equal "other", record(Proficiency, "light-armor").category
  end
end
