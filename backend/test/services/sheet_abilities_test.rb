require "test_helper"

class SheetAbilitiesTest < ActiveSupport::TestCase
  setup do
    @character = Character.new(strength: 9, dexterity: 12, constitution: 10, intelligence: 18, wisdom: 7)
    @character.character_classes.build(level: 5)
    @sheet = SheetAbilities.new(@character)
  end

  test "modifiers round down and preserve missing scores in sheet order" do
    assert_equal [ [ "str", 9, -1 ], [ "dex", 12, 1 ], [ "con", 10, 0 ],
      [ "int", 18, 4 ], [ "wis", 7, -2 ], [ "cha", nil, nil ] ],
      @sheet.abilities.map(&:values)
  end

  test "proficiency uses total class levels across all five bands" do
    levels = { [] => nil, [ 1 ] => 2, [ 4 ] => 2, [ 3, 2 ] => 3, [ 8 ] => 3,
      [ 9 ] => 4, [ 12 ] => 4, [ 13 ] => 5, [ 16 ] => 5, [ 17 ] => 6, [ 20 ] => 6 }
    assert_equal levels.values, levels.keys.map { |classes|
      character = Character.new
      classes.each { |level| character.character_classes.build(level: level) }
      SheetAbilities.new(character).proficiency_bonus
    }
  end
end
