require "test_helper"
require "support/sheet_normalizer"

class SheetFeaturesTest < ActiveSupport::TestCase
  include SheetNormalizer

  setup do
    capture_io { load Rails.root.join("db/seeds.rb") }
    @brenna = Character.find_by!(name: "Brenna Duskhollow")
    @alarra = Character.find_by!(name: "Alarra Vane")
    @thorn = Character.find_by!(name: "Thorn Grimsby")
    @vesper = Character.find_by!(name: "Vesper Quill")
  end

  test "feature groups match all four golden fixtures in order after normalizing ids" do
    %w[brenna alarra thorn vesper].each do |name|
      sheet = JSON.parse(Rails.root.join("../contracts/character-sheet/#{name}.json").read)
      character = Character.find_by!(name: sheet.fetch("name"))
      actual = SheetFeatures.new(CharacterSheet.new(character)).feature_groups.map(&:deep_stringify_keys)

      assert_equal normalize_sheet("feature_groups" => sheet.fetch("feature_groups")),
        normalize_sheet("feature_groups" => actual), name

      ids = actual.flat_map { |group| group["features"].flat_map { |f| [ f["id"], *f["children"].pluck("id") ] } }

      assert_equal ids.size, ids.compact.uniq.size, name
    end
  end

  test "groups follow class-with-subclass order, merge race and subrace, split feats and place manual rows under Other" do
    kethra = Character.find_by!(name: "Kethra Ironsong")

    assert_equal [], SheetFeatures.new(CharacterSheet.new(kethra)).feature_groups

    @vesper.character_classes.find_by!(name: "Wizard").update!(position: 3)
    reordered = SheetFeatures.new(CharacterSheet.new(@vesper.reload)).feature_groups.map { |group| [ group[:kind], group[:label] ] }
    expected_reordered = [
      [ "class", "Rogue 2" ],
      [ "class", "Wizard 5" ],
      [ "subclass", "Divination" ],
      [ "race", "Rock gnome" ],
    ]

    assert_equal expected_reordered, reordered

    @brenna.character_features.create!(
      name: "Tough",
      description: "Extra hit points",
      position: 20,
      origins: [ {
        kind: "feat", grant_key: "feat:tough:1", level: 8,
        source: { content_type: "feat", source_key: SrdImporter::SOURCE_KEY, external_key: "tough", name: "Tough" },
      } ]
    )
    @brenna.character_features.create!(
      name: "Lucky",
      description: "Three luck points",
      position: 21,
      origins: [ {
        kind: "feat", grant_key: "feat:lucky:1",
        source: { content_type: "feat", source_key: SrdImporter::SOURCE_KEY, external_key: "lucky", name: "Lucky" },
      } ]
    )
    @brenna.character_features.create!(name: "House blessing", description: "Advantage on tavern wagers", position: 22)

    groups = SheetFeatures.new(CharacterSheet.new(@brenna.reload)).feature_groups.last(3)
    expected_tail = [
      [ "feat", "Feat, taken at level 8", [ "Tough" ] ],
      [ "feat", "Feat", [ "Lucky" ] ],
      [ "other", "Other", [ "House blessing" ] ],
    ]

    assert_equal expected_tail, groups.map { |g| [ g[:kind], g[:label], g[:features].pluck(:name) ] }
  end

  test "within each group features follow saved position and nest under a present catalog parent" do
    @brenna.character_features.find_by!(name: "Repelling blast").update!(position: 0)
    warlock_group = SheetFeatures.new(CharacterSheet.new(@brenna.reload)).feature_groups.first
    invocations = warlock_group[:features].find { |f| f[:name] == "Eldritch invocations" }

    assert_equal [ "Repelling blast", "Agonizing blast", "Devil's sight" ], invocations[:children].pluck(:name)

    @brenna.character_features.find_by!(name: "Eldritch invocations").destroy!
    promoted = SheetFeatures.new(CharacterSheet.new(@brenna.reload)).feature_groups.first[:features]

    assert_equal [ "Pact magic", "Repelling blast", "Agonizing blast", "Devil's sight", "Pact of the blade" ],
      promoted.pluck(:name)

    kethra = Character.find_by!(name: "Kethra Ironsong")
    kethra.update!(race_name: "Dragonborn", subrace_name: nil)
    ancestry = Trait.find_by!(external_key: "draconic-ancestry")
    black = Trait.find_by!(external_key: "draconic-ancestry-black")
    origin = [ {
      kind: "race", grant_key: "race:dragonborn:1",
      source: { content_type: "race", source_key: SrdImporter::SOURCE_KEY, external_key: "dragonborn", name: "Dragonborn" },
    } ]
    kethra.character_features.create!(name: "Draconic ancestry", trait: ancestry, position: 0, origins: origin)
    kethra.character_features.create!(name: "Black", trait: black, position: 1,
      origins: [ origin.first.merge(grant_key: "race:dragonborn:2") ])

    race_features = SheetFeatures.new(CharacterSheet.new(kethra.reload)).feature_groups.first[:features]

    assert_equal [ "Draconic ancestry" ], race_features.pluck(:name)

    assert_equal [ "Black" ], race_features.first[:children].pluck(:name)
  end

  test "Pact magic and Dark One's blessing scale with warlock level and Charisma" do
    warlock = @brenna.character_classes.first
    pact_table = {
      1 => "One 1st-level slot, short rest",
      2 => "Two 1st-level slots, short rest",
      3 => "Two 2nd-level slots, short rest",
      5 => "Two 3rd-level slots, short rest",
      7 => "Two 4th-level slots, short rest",
      9 => "Two 5th-level slots, short rest",
      11 => "Three 5th-level slots, short rest",
      17 => "Four 5th-level slots, short rest",
    }
    pact_table.each do |level, expected|
      warlock.update!(level: level)

      assert_equal expected, summary_for(@brenna.reload, "Pact magic"), "warlock #{level}"
    end

    warlock.update!(level: 1)
    @brenna.update!(charisma: 6)

    assert_equal "1 temporary hit point after dropping a foe", summary_for(@brenna.reload, "Dark One's blessing")

    warlock.update!(level: 9)
    @brenna.update!(charisma: 20)

    assert_equal "14 temporary hit points after dropping a foe", summary_for(@brenna.reload, "Dark One's blessing")
  end

  test "Channel divinity, Destroy undead and Preserve life scale with cleric and paladin levels" do
    cleric = @alarra.character_classes.first
    cleric_table = {
      2 => [ "One use, short rest", "Turn destroys CR 1/2 and below", "Heal 10 hit points, split within 30 ft" ],
      5 => [ "One use, short rest", "Turn destroys CR 1/2 and below", "Heal 25 hit points, split within 30 ft" ],
      6 => [ "Two uses, short rest", "Turn destroys CR 1/2 and below", "Heal 30 hit points, split within 30 ft" ],
      8 => [ "Two uses, short rest", "Turn destroys CR 1 and below", "Heal 40 hit points, split within 30 ft" ],
      11 => [ "Two uses, short rest", "Turn destroys CR 2 and below", "Heal 55 hit points, split within 30 ft" ],
      14 => [ "Two uses, short rest", "Turn destroys CR 3 and below", "Heal 70 hit points, split within 30 ft" ],
      17 => [ "Two uses, short rest", "Turn destroys CR 4 and below", "Heal 85 hit points, split within 30 ft" ],
      18 => [ "Three uses, short rest", "Turn destroys CR 4 and below", "Heal 90 hit points, split within 30 ft" ],
    }
    cleric_table.each do |level, (channel, destroy, preserve)|
      cleric.update!(level: level)
      @alarra.reload

      assert_equal channel, summary_for(@alarra, "Channel divinity"), "cleric #{level}"

      assert_equal destroy, summary_for(@alarra, "Destroy undead"), "cleric #{level}"

      assert_equal preserve, summary_for(@alarra, "Preserve life"), "cleric #{level}"
    end

    kethra = Character.find_by!(name: "Kethra Ironsong")
    kethra.character_classes.destroy_all
    paladin = CatalogClass.find_by!(external_key: "paladin")
    kethra.character_classes.create!(name: "Paladin", level: 3, position: 0, catalog_class: paladin)
    feature = Feature.find_by!(external_key: "channel-divinity")
    kethra.character_features.create!(name: "Channel divinity", feature: feature, position: 0,
      origins: [ {
        kind: "class", grant_key: "class:paladin:cd",
        source: { content_type: "class", source_key: SrdImporter::SOURCE_KEY, external_key: "paladin", name: "Paladin" },
      } ])

    assert_equal "One use, short rest", summary_for(kethra.reload, "Channel divinity")
  end

  test "Second wind, Action surge and Extra attack scale with fighter and martial class levels" do
    fighter = @thorn.character_classes.first
    fighter_table = {
      1 => [ "Heal 1d10+1, short rest", "One extra action, short rest", "Attack twice with the Attack action" ],
      5 => [ "Heal 1d10+5, short rest", "One extra action, short rest", "Attack twice with the Attack action" ],
      11 => [ "Heal 1d10+11, short rest", "One extra action, short rest", "Attack three times with the Attack action" ],
      17 => [ "Heal 1d10+17, short rest", "Two extra actions, short rest", "Attack three times with the Attack action" ],
      20 => [ "Heal 1d10+20, short rest", "Two extra actions, short rest", "Attack four times with the Attack action" ],
    }
    fighter_table.each do |level, (wind, surge, attack)|
      fighter.update!(level: level)
      @thorn.reload

      assert_equal wind, summary_for(@thorn, "Second wind"), "fighter #{level}"

      assert_equal surge, summary_for(@thorn, "Action surge"), "fighter #{level}"

      assert_equal attack, summary_for(@thorn, "Extra attack"), "fighter #{level}"
    end

    %w[barbarian-extra-attack monk-extra-attack paladin-extra-attack ranger-extra-attack].each do |key|
      feature = Feature.find_by!(external_key: key)
      @thorn.character_features.find_by!(name: "Extra attack").update!(feature: feature)

      assert_equal "Attack twice with the Attack action", summary_for(@thorn.reload, "Extra attack"), key
    end
  end

  test "Arcane recovery and Sneak attack scale with wizard and rogue levels" do
    wizard = @vesper.character_classes.find_by!(name: "Wizard")
    recovery_table = {
      1 => "Regain up to one slot level after a short rest",
      2 => "Regain up to one slot level after a short rest",
      3 => "Regain up to two slot levels after a short rest",
      5 => "Regain up to three slot levels after a short rest",
      19 => "Regain up to ten slot levels after a short rest",
      20 => "Regain up to ten slot levels after a short rest",
    }
    recovery_table.each do |level, expected|
      wizard.update!(level: level)

      assert_equal expected, summary_for(@vesper.reload, "Arcane recovery"), "wizard #{level}"
    end

    rogue = @vesper.character_classes.find_by!(name: "Rogue")
    sneak_table = {
      1 => "1d6 extra, once a turn",
      2 => "1d6 extra, once a turn",
      3 => "2d6 extra, once a turn",
      5 => "3d6 extra, once a turn",
      19 => "10d6 extra, once a turn",
    }
    sneak_table.each do |level, expected|
      rogue.update!(level: level)

      assert_equal expected, summary_for(@vesper.reload, "Sneak attack"), "rogue #{level}"
    end
  end

  test "Expertise lists skills and tools with effective expertise rank and drops them when overridden" do
    @vesper.character_proficiencies.find_by!(name: "Stealth").update!(rank: "expertise")

    assert_equal "Double proficiency on Investigation, Stealth and thieves' tools",
      summary_for(@vesper.reload, "Expertise")

    @vesper.character_proficiencies.find_by!(name: "Thieves' tools").update!(rank_override: "proficient")
    @vesper.character_proficiencies.find_by!(name: "Stealth").update!(rank_override: "proficient")

    assert_equal "Double proficiency on Investigation", summary_for(@vesper.reload, "Expertise")

    @vesper.character_proficiencies.find_by!(name: "Investigation").update!(rank_override: "proficient")

    assert_nil summary_for(@vesper.reload, "Expertise")

    @vesper.character_proficiencies.find_by!(name: "Investigation").update!(rank_override: "expertise")
    @vesper.character_features.find_by!(name: "Expertise").update!(feature: Feature.find_by!(external_key: "bard-expertise-1"))

    assert_equal "Double proficiency on Investigation", summary_for(@vesper.reload, "Expertise")
  end

  test "homebrew features do not trigger SRD handlers and unsummarized features fall back to description or nil" do
    homebrew = @brenna.user.homebrew_source
    custom_class = CatalogClass.create!(content_source: homebrew, external_key: "warlock", name: "Witch", hit_die: 8)
    homebrew_feature = Feature.create!(
      content_source: homebrew,
      external_key: "second-wind",
      name: "Second wind",
      catalog_class: custom_class,
      level: 1,
      summary: "Breathe deeply once per day"
    )
    @brenna.character_features.create!(name: "Homebrew wind", feature: homebrew_feature, position: 30)

    assert_equal "Breathe deeply once per day", summary_for(@brenna.reload, "Homebrew wind")

    plain = Feature.find_by!(external_key: "indomitable-1-use")
    @thorn.character_features.create!(name: "Indomitable", feature: plain, position: 30)

    assert_nil summary_for(@thorn.reload, "Indomitable")

    @thorn.character_features.create!(name: "Oath", description: nil, position: 31)

    assert_nil summary_for(@thorn.reload, "Oath")
  end

  private

  def summary_for(character, name)
    SheetFeatures.new(CharacterSheet.new(character)).feature_groups.flat_map { |g| g[:features] }.find { |f| f[:name] == name }.fetch(:summary)
  end
end
