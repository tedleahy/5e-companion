class RequireCharacterScores < ActiveRecord::Migration[8.1]
  SCORES = %i[strength dexterity constitution intelligence wisdom charisma].freeze

  def up
    # Only the list-only seeds lack scores. Preserve any values already entered.
    execute <<~SQL
      UPDATE characters AS c SET
        strength = COALESCE(c.strength, s.strength),
        dexterity = COALESCE(c.dexterity, s.dexterity),
        constitution = COALESCE(c.constitution, s.constitution),
        intelligence = COALESCE(c.intelligence, s.intelligence),
        wisdom = COALESCE(c.wisdom, s.wisdom),
        charisma = COALESCE(c.charisma, s.charisma)
      FROM users AS u, (VALUES
        ('demo@example.test', 'Mudge Tealeaf', 8, 16, 12, 14, 12, 10),
        ('demo@example.test', 'Kethra Ironsong', 16, 12, 14, 8, 10, 14),
        ('other@example.test', 'Orik Stonehand', 16, 14, 16, 8, 10, 10)
      ) AS s(email, name, strength, dexterity, constitution, intelligence, wisdom, charisma)
      WHERE c.user_id = u.id AND u.email = s.email AND c.name = s.name
    SQL
    SCORES.each { |score| change_column_null :characters, score, false }
  end

  def down
    SCORES.each { |score| change_column_null :characters, score, true }
  end
end
