require "test_helper"

class CharacterSheetSeedsTest < ActiveSupport::TestCase
  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @demo = User.find_by!(email: "demo@example.test")
    @brenna = @demo.characters.find_by!(name: "Brenna Duskhollow")
  end

  def each_sheet
    %w[brenna alarra thorn vesper].each do |name|
      sheet = JSON.parse(Rails.root.join("../contracts/character-sheet/#{name}.json").read)
      yield @demo.characters.find_by!(name: sheet["name"]), sheet
    end
  end

  test "full character facts and ordered classes match the contracts" do
    each_sheet do |c, sheet|
      assert_equal sheet["abilities"].pluck("score"), [ c.strength, c.dexterity, c.constitution, c.intelligence, c.wisdom, c.charisma ]

      assert_equal sheet["ancestry"].values, [ c.race.name, c.subrace_name ]

      assert_equal sheet["classes"].map { |row| row.values_at("name", "level", "subclass_name") },
        c.character_classes.order(:position).map { |row| [ row.catalog_class.name, row.level, row.subclass_name ] }

      assert_equal sheet["hit_points"].values, [ c.current_hit_points, c.maximum_hit_points, c.temporary_hit_points ]

      assert_equal sheet["money"].values, [ c.copper_pieces, c.silver_pieces, c.electrum_pieces, c.gold_pieces, c.platinum_pieces ]

      assert_equal sheet["profile"].compact, c.profile

      assert_equal sheet.slice("alignment", "background_name", "notes", "inspiration"), c.attributes.slice("alignment", "background_name", "notes", "inspiration")

      assert_equal({ "armor_class" => sheet.dig("armor_class", "override") }.compact, c.overrides)
    end
  end

  test "proficiencies, languages and Acolyte grants" do
    each_sheet do |c, sheet|
      rows = c.character_proficiencies
      expected = sheet["skills"].select { |s| %w[proficient expertise].include?(s["rank"]) }
      assert_equal expected.map { |s| [ *s.values_at("name", "ability", "rank"), s.dig("bonus", "override") ] }.sort,
        rows.where(category: "skill").pluck(:name, :ability, :rank, :bonus_override).sort

      assert_equal sheet["saving_throws"].select { |s| s["proficient"] }.pluck("ability").sort, rows.where(category: "saving_throw").pluck(:ability).sort

      assert_equal sheet["proficiencies"].map { |p| [ p["name"], p["category"], p["rank"] || "proficient" ] }.sort,
        rows.where.not(category: %w[skill saving_throw]).pluck(:name, :category, :rank).sort

      assert_empty rows.where(proficiency_id: nil)

      assert_equal sheet["languages"].pluck("name").sort, c.character_languages.pluck(:name).sort
    end
    alarra = @demo.characters.find_by!(name: "Alarra Vane")
    grants = (alarra.character_proficiencies + alarra.character_languages).select do |row|
      row.origins.any? { |o| o["kind"] == "background" && o.dig("source", "name") == "Acolyte" }
    end
    assert_equal %w[Celestial Infernal Insight Religion], grants.map(&:name).sort
  end

  test "ordered features including choices and class scoped resources" do
    each_sheet do |c, sheet|
      features = sheet["feature_groups"].flat_map { |g| g["features"] }.flat_map { |f| [ f, *f["children"] ] }
      assert_equal features.pluck("name"), c.character_features.order(:position).pluck(:name)

      assert c.character_features.all? { |f| f.origins.present? && (f.feature || f.trait || f.description.present?) }

      assert_equal sheet["resources"].map { |r| r.values_at("name", "current", "reset_on") }.sort,
        c.character_resources.pluck(:name, :current, :reset_on).sort

      assert_equal c.character_classes.ids.sort, c.character_resources.where(key: "hit_dice").pluck(:character_class_id).sort

      assert_empty c.character_resources.where("key LIKE 'spell_slot_%'").where.not(character_class_id: nil)
    end
    assert_equal "eldritch-invocation-agonizing-blast", @brenna.character_features.find_by!(name: "Agonizing blast").feature.external_key

    assert_equal "Half-elf", @brenna.character_features.find_by!(name: "Darkvision").origins.first.dig("source", "name")
  end

  test "inventory retains stack order, equipment, attunement and containers" do
    each_sheet do |c, sheet|
      items = sheet["items"].index_by { |i| i["id"] }
      expected = items.values.map do |i|
        [ *i.values_at("name", "quantity", "equipped", "equipped_slot", "attuned"), items.dig(i["container_id"], "name") ]
      end
      actual = c.character_items.order(:position).map { |i| [ i.name, i.quantity, i.equipped, i.equipped_slot, i.attuned, i.container_item&.name ] }
      assert_equal expected, actual

      assert_empty c.character_items.where(equipment_id: nil).where.not(name: [ "Prayer book", "300 gp diamond" ])
    end
  end

  test "two private homebrew spells carry casting details" do
    spells = Spell.where(content_source: @demo.homebrew_source).order(:name)
    assert_equal [ "Armor of Agathys", "Hex" ], spells.pluck(:name)

    assert_equal [ false, true ], spells.pluck(:requires_concentration)

    assert_equal [ [ "1 action", "Self", "1 hour" ], [ "1 bonus action", "90 feet", "Up to 1 hour" ] ],
      spells.map { |s| s.data.values_at("casting_time", "range", "duration") }
  end

  test "casting paths, limited uses, attack order and concentration" do
    each_sheet do |c, sheet|
      expected = sheet["spells"].flat_map do |spell|
        spell["paths"].map { |p| [ spell["name"], spell["level"], p["prepared"], p["casting_source_id"]&.delete_prefix("#{sheet['id']}-cast-") ] }
      end
      actual = c.character_spells.map do |s|
        source = s.character_class&.name&.downcase || ("magic-initiate" if s.spellcasting_ability == "wis")
        [ s.spell.name, s.level, s.prepared? || s.roles.include?("always_prepared"), source ]
      end
      assert_equal expected.sort_by(&:to_s), actual.sort_by(&:to_s)
    end
    assert_equal 7, @demo.characters.find_by!(name: "Alarra Vane").character_spells.count { |s| s.roles.include?("always_prepared") }

    paths = @brenna.character_spells.where(name: "Cure wounds").order(:cast_at_level)
    assert_equal [ 1, 2 ], paths.pluck(:cast_at_level)

    assert_equal [ "Magic initiate", "Ring of spell storing" ], paths.map { |s| s.origins.first.dig("source", "name") }

    assert_empty @brenna.character_spells.where.not(character_class_id: nil).where.not(cast_at_level: nil)

    assert_equal "Eldritch blast", @brenna.character_spells.order(:id).first.name

    assert_equal "Hex", @brenna.character_effects.sole.source_character_spell.spell.name

    assert_equal "1d6+2", @brenna.character_actions.find_by!(name: "Pact blade").state["damage"]
  end

  test "each fixed Cure wounds path shares a source with its own resource" do
    paths = @brenna.character_spells.where(name: "Cure wounds").order(:cast_at_level)
    sources = paths.map { |path| path.origins.first.fetch("source") }
    pools = @brenna.character_resources.where(key: %w[magic_initiate ring_of_spell_storing]).order(:key)
    assert_equal sources, pools.map { |pool| pool.origins.dig(0, "source") }

    assert_equal sources.first, @brenna.character_features.find_by!(name: "Magic initiate").origins.first.fetch("source")
  end

  test "sparse resources use sentence case" do
    assert_equal "Lay on hands", @demo.characters.find_by!(name: "Kethra Ironsong").character_resources.sole.name

    assert_equal "Hit dice", @demo.characters.find_by!(name: "Mudge Tealeaf").character_resources.sole.name
  end

  test "Mudge recovers hit dice on a long rest" do
    assert_equal "long_rest", @demo.characters.find_by!(name: "Mudge Tealeaf").character_resources.sole.reset_on
  end

  test "reseed renames Mudge's old Sneak Attack in place" do
    features = @demo.characters.find_by!(name: "Mudge Tealeaf").character_features
    original = features.sole
    original.update!(name: "Sneak Attack")
    capture_io { load Rails.root.join("db/seeds/character_list.rb") }

    assert_equal [ [ original.id, "Sneak attack" ] ], features.reload.pluck(:id, :name)
  end

  test "reseed upgrades old list rows in place and leaves sparse characters alone" do
    @brenna.update!(overrides: { armor_class: 13 })
    models = [ Character, CharacterItem, CharacterResource, CharacterFeature, CharacterLanguage, CharacterProficiency, CharacterSpell, CharacterAction, Spell ]
    ids = models.map { |m| m.order(:id).ids }
    capture_io { load Rails.root.join("db/seeds.rb") }
    assert_empty @brenna.reload.overrides

    assert_equal ids, models.map { |m| m.order(:id).ids }

    assert_equal [ "Kethra Ironsong", "Mudge Tealeaf" ], @demo.characters.where(strength: nil).order(:name).pluck(:name)

    assert_equal "other@example.test", Character.find_by!(name: "Orik Stonehand").user.email
  end
end
