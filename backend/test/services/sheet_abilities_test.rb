require "test_helper"

class SheetAbilitiesTest < ActiveSupport::TestCase
  setup do
    @character = Character.new(strength: 9, dexterity: 12, constitution: 10, intelligence: 18, wisdom: 7)
    @character.character_classes.build(level: 5)
    @sheet = SheetAbilities.new(@character)
  end

  test "modifiers round down and preserve missing scores in sheet order" do
    assert_equal [ [ "str", 9, -1 ], [ "dex", 12, 1 ], [ "con", 10, 0 ],
      [ "int", 18, 4 ], [ "wis", 7, -2 ], [ "cha", nil, nil ], ],
      @sheet.abilities.map(&:values)
  end

  test "proficiency uses total class levels across all five bands" do
    levels = { [] => nil, [ 1 ] => 2, [ 4 ] => 2, [ 3, 2 ] => 3, [ 8 ] => 3,
      [ 9 ] => 4, [ 12 ] => 4, [ 13 ] => 5, [ 16 ] => 5, [ 17 ] => 6, [ 20 ] => 6, }
    assert_equal levels.values, levels.keys.map { |classes|
      character = Character.new
      classes.each { |level| character.character_classes.build(level: level) }
      SheetAbilities.new(character).proficiency_bonus
    }
  end

  test "saves use catalog or manual training and retain the original bonus" do
    @character.character_proficiencies.build(category: "tool", ability: "wis", rank: "proficient",
      proficiency: Proficiency.new(category: "saving_throw", ability: "str"))
    @character.character_proficiencies.build(category: "saving_throw", ability: "dex",
      rank: "proficient", bonus_override: 0)

    assert_equal [ [ "str", true, 2 ], [ "dex", true, 0 ], [ "con", false, 0 ],
      [ "int", false, 4 ], [ "wis", false, -2 ], [ "cha", false, nil ], ],
      @sheet.saving_throws.map { |save| [ save[:ability], save[:proficient], save.dig(:bonus, :value) ] }

    assert_equal({ value: 0, calculated: 4, override: 0 }, @sheet.saving_throws.second[:bonus])
  end

  test "standard skills use effective training, rank and bonus overrides" do
    source = SrdImporter.new.call
    owner = User.create!(email: "skill@example.test", password: "a-password")
    Proficiency.create!(content_source: owner.homebrew_source, category: "skill", name: "Sailing", ability: "dex")
    stealth = Proficiency.find_by!(content_source: source, external_key: "skill-stealth")
    @character.character_proficiencies.build(proficiency: stealth, category: "tool", ability: "wis",
      rank: "proficient", rank_override: "expertise", bonus_override: 6)
    train("ANIMAL HANDLING", "int", "proficient")
    train("Athletics", "str", "half")
    train("Deception", "cha", "expertise", 2)
    skills = @sheet.skills.index_by { |skill| skill[:key] }

    assert_equal %w[acrobatics animal_handling arcana athletics deception history insight intimidation
      investigation medicine nature perception performance persuasion religion sleight_of_hand stealth survival], skills.keys

    assert_equal "Sleight of hand", skills.fetch("sleight_of_hand")[:name]

    assert_equal [ [ nil, 1 ], [ "proficient", 7 ], [ "half", 0 ], [ "expertise", 2 ], [ nil, nil ] ],
      skills.values_at("acrobatics", "animal_handling", "athletics", "deception", "performance")
        .map { |skill| [ skill[:rank], skill.dig(:bonus, :value) ] }

    assert_equal({ key: "stealth", name: "Stealth", ability: "dex", rank: "expertise",
      rank_overridden: true, bonus: { value: 6, calculated: 7, override: 6 }, }, skills["stealth"])
  end

  test "duplicate skills resolve rank, ability and bonus independently in both orders" do
    source = SrdImporter.new.call
    @character.wisdom = 13
    %w[perception medicine insight].each do |name|
      skill = Proficiency.find_by!(content_source: source, external_key: "skill-#{name}")
      @character.character_proficiencies.build(proficiency: skill, rank: "proficient",
        bonus_override: name == "medicine" ? 9 : nil)
    end
    # This row loses on rank, but its bonus override still applies.
    train("Perception", "wis", "expertise", 6).rank_override = "half"
    train("medicine", "int", "half").rank_override = "proficient"
    train("Insight", "int", "half", 0).rank_override = "expertise"

    train("History", "int", "half", 8).id = 2
    train("History", "wis", "proficient", 5).id = 1

    both_orders do |sheet|
      skills = sheet.skills.index_by { |skill| skill[:key] }
      assert_equal [ [ "proficient", false, 4, 6 ], [ "proficient", false, 4, 9 ], [ "expertise", true, 7, 0 ] ],
        skills.values_at("perception", "medicine", "insight").map { |skill|
          [ skill[:rank], skill[:rank_overridden], skill.dig(:bonus, :calculated), skill.dig(:bonus, :override) ]
        }

      assert_equal({ value: 5, calculated: 4, override: 5 }, skills.fetch("history")[:bonus])

      assert_equal 16, sheet.passives[:perception]
    end
  end

  test "duplicate saves keep either override and prefer the catalog on conflict in both orders" do
    @character.strength = 18
    %w[str dex con].each do |ability|
      @character.character_proficiencies.build(rank: "proficient", bonus_override: ability == "dex" ? nil : 12,
        proficiency: Proficiency.new(category: "saving_throw", ability: ability))
      @character.character_proficiencies.build(category: "saving_throw", ability: ability,
        rank: "proficient", bonus_override: ability == "str" ? nil : 0)
    end

    both_orders do |sheet|
      assert_equal [ 12, 0, 12 ], sheet.saving_throws.first(3).map { |save| save.dig(:bonus, :value) }
    end
  end

  def both_orders
    yield SheetAbilities.new(@character)
    @character.character_proficiencies.target.reverse!
    yield SheetAbilities.new(@character)
  end

  def train(name, ability, rank, override = nil)
    @character.character_proficiencies.build(name: name, category: "skill", ability: ability,
      rank: rank, bonus_override: override)
  end

  test "Remarkable athlete rounds up only on untrained physical checks" do
    source = SrdImporter.new.call
    train("Athletics", "str", "proficient")
    assert_nil @sheet.skills_note

    grant(source, "remarkable-athlete")
    sheet = SheetAbilities.new(@character)
    assert_equal [ 2, 2, 2, nil, nil, nil ], CharacterPayloads::ABILITIES.map { |key| sheet.half_bonus(key) }

    assert_equal [ [ "half", 3 ], [ nil, -2 ], [ "proficient", 2 ] ], checks(sheet)

    assert_equal 1, sheet.saving_throws.second.dig(:bonus, :value)

    assert_equal "Remarkable athlete adds half proficiency, rounded up, to Strength, Dexterity and Constitution checks without proficiency, initiative included.", sheet.skills_note
  end

  def grant(source, key)
    @character.character_features.build(feature: Feature.find_by!(content_source: source, external_key: key))
  end

  def checks(sheet)
    sheet.skills.values_at(0, 1, 3).map { |skill| [ skill[:rank], skill.dig(:bonus, :value) ] }
  end

  test "Jack of all trades rounds down and never stacks with training or Remarkable athlete" do
    source = SrdImporter.new.call
    grant(source, "jack-of-all-trades")
    train("Athletics", "str", "expertise")
    assert_equal [ [ "half", 2 ], [ "half", -1 ], [ "expertise", 5 ] ], checks(@sheet)

    assert_match(/Jack of all trades.*rounded down/, @sheet.skills_note)

    grant(source, "remarkable-athlete")
    both = SheetAbilities.new(@character)
    assert_equal [ [ "half", 3 ], [ "half", -1 ], [ "expertise", 5 ] ], checks(both)

    assert_match(/Remarkable athlete.*Jack of all trades/, both.skills_note)
  end

  test "passives add ten to effective bonuses and leave unknown values nil" do
    SrdImporter.new.call
    train("Perception", "wis", "expertise")
    train("Investigation", "int", "proficient", 0)
    assert_equal({ perception: 14, investigation: 10, insight: 8 }, @sheet.passives)

    assert_equal({ perception: nil, investigation: nil, insight: nil }, SheetAbilities.new(Character.new).passives)
  end
end
