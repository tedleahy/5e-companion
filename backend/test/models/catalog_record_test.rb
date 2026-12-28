require "test_helper"

class CatalogRecordTest < ActiveSupport::TestCase
  setup do
    @source = ContentSource.create!(name: "System Reference Document", source_type: "official")
  end

  test "each table stores rules and enforces a source-scoped external key" do
    other = ContentSource.create!(name: "Supplement", source_type: "third_party")
    catalog_class = add(CatalogClass, "fighter", hit_die: 10)
    race = add(Race, "dwarf", walking_speed: 25, size: "medium")

    {
      CatalogClass => { hit_die: 6 },
      Subclass => { catalog_class: catalog_class, subclass_flavor: "Tradition", description: "Study" },
      Feature => { catalog_class: catalog_class, level: 1, source_position: 0, is_automatic: true, description: "Training" },
      Race => { walking_speed: 30, size: "small" },
      Subrace => { race: race, description: "Hill people" },
      Trait => { description: "Sharp senses" },
      Spell => { level: 1, school: "abjuration", description: "Protection", is_ritual: true, requires_concentration: true },
      Equipment => { is_magic: true, rarity: "rare", description: "Glows" },
      EquipmentCategory => {},
      Proficiency => { category: "skill", ability: "wis" },
      Language => { language_type: "Secret", script: "Dwarvish" },
      Condition => { description: "Can't see" },
    }.each do |model, promoted|
      first = add(model, "shared-key", **promoted, data: { "rule" => [ "example" ] })
      second = add(model, "shared-key", **promoted, content_source: other)

      assert_equal({ "rule" => [ "example" ] }, first.reload.data)

      assert_equal({}, second.reload.data)

      assert_equal promoted.values, first.values_at(*promoted.keys)

      row = first.attributes.except("id")
      reject_write(ActiveRecord::RecordNotUnique) { model.insert!(row) }
      reject_write(ActiveRecord::CheckViolation) { model.insert!(row.merge("external_key" => "bad", "data" => [])) }
    end
  end

  test "homebrew gets a UUID external key and Rails checks the rules object" do
    owner = User.create!(email: "writer@example.test", password: "a-password")
    spell = Spell.create!(content_source: owner.homebrew_source, name: "Frostbite", level: 0, school: "evocation")

    assert_match(/\A[\da-f-]{36}\z/, spell.external_key)

    spell.data = []

    assert_not spell.valid?

    assert_includes spell.errors[:data], "must be an object"
  end

  test "official and third-party catalog rows require an external key" do
    %w[official third_party].each do |source_type|
      source = ContentSource.create!(name: source_type, source_type: source_type)
      spell = Spell.new(content_source: source, name: "Fireball", level: 3, school: "evocation")

      assert_not spell.valid?, "Expected a missing external key to be invalid for #{source_type}"

      assert_includes spell.errors[:external_key], "can't be blank"
    end
  end

  test "retirement excludes a row from active listings while associations still resolve it" do
    race = add(Race, "dwarf", walking_speed: 25, size: "medium")
    hill = add(Subrace, "hill-dwarf", race: race)

    assert_includes Race.active, race

    race.update!(retired_at: Time.current)

    assert_not_includes Race.active, race

    assert_equal race, hill.reload.race
  end

  test "summary columns are optional and spells can opt into attacks after casting" do
    rows = [
      add(Feature, "surge", catalog_class: add(CatalogClass, "fighter", hit_die: 10), level: 2),
      add(Trait, "darkvision"),
      add(Spell, "moonbeam", level: 2, school: "evocation"),
      add(Equipment, "equipment/longsword"),
    ]

    rows.each do |row|
      assert_nil row.reload.summary

      row.update!(summary: "Short rules line")

      assert_equal "Short rules line", row.reload.summary
    end

    spell = rows.grep(Spell).sole

    assert_not spell.attacks_after_casting?

    spell.update!(attacks_after_casting: true)

    assert_predicate spell.reload, :attacks_after_casting?
  end

  test "the database constrains catalog ranges vocabularies and exclusive references" do
    catalog_class = add(CatalogClass, "fighter", hit_die: 10)
    subclass = add(Subclass, "champion", catalog_class: catalog_class)
    item = add(Equipment, "equipment/longsword")
    category = add(EquipmentCategory, "weapons")

    invalid = {
      CatalogClass => [ { hit_die: 0 } ],
      Spell => [ { level: -1, school: "evocation" }, { level: 10, school: "evocation" } ],
      Race => [ { walking_speed: 30, size: "colossal" } ],
      Equipment => [ { rarity: "unknown" } ],
      Feature => [
        { level: 1 },
        { level: 1, class_id: catalog_class.id, subclass_id: subclass.id },
        { level: 0, class_id: catalog_class.id },
        { level: 21, class_id: catalog_class.id },
        { level: 1, class_id: catalog_class.id, source_position: -1 },
      ],
      Proficiency => [
        { category: "language" },
        { category: "skill", ability: "luck" },
        { category: "weapon", equipment_id: item.id, equipment_category_id: category.id },
      ],
    }

    invalid.each do |model, cases|
      cases.each do |attributes|
        reject_write(ActiveRecord::CheckViolation) do
          model.insert!(attributes.merge(content_source_id: @source.id, external_key: "bad", name: "Bad row"))
        end
      end
    end
  end

  test "spells and features can be stored at their highest levels" do
    spell = add(Spell, "wish", level: 9, school: "conjuration")
    barbarian = add(CatalogClass, "barbarian", hit_die: 12)
    feature = add(Feature, "primal-champion", catalog_class: barbarian, level: 20)

    assert_equal 9, spell.reload.level

    assert_equal 20, feature.reload.level
  end

  test "races accept every documented size" do
    %w[tiny small medium large huge gargantuan].each do |size|
      race = add(Race, size, walking_speed: 30, size: size)

      assert_equal size, race.reload.size
    end
  end

  test "equipment accepts every documented rarity" do
    %w[common uncommon rare very_rare legendary artifact varies].each do |rarity|
      item = add(Equipment, rarity, is_magic: true, rarity: rarity)

      assert_equal rarity, item.reload.rarity
    end
  end

  test "proficiencies accept every documented category and ability" do
    %w[skill saving_throw weapon armor tool other].each do |category|
      proficiency = add(Proficiency, category, category: category)

      assert_equal category, proficiency.reload.category
    end

    %w[str dex con int wis cha].each do |ability|
      proficiency = add(Proficiency, "save-#{ability}", category: "saving_throw", ability: ability)

      assert_equal ability, proficiency.reload.ability
    end
  end

  test "sources and catalog parents cannot be removed while their dependents exist" do
    catalog_class = add(CatalogClass, "fighter", hit_die: 10)
    subclass = add(Subclass, "champion", catalog_class: catalog_class)
    parent = add(Feature, "maneuvers", subclass: subclass, level: 3)
    child = add(Feature, "feint", subclass: subclass, level: 3, parent_feature: parent)
    race = add(Race, "dwarf", walking_speed: 25, size: "medium")
    subrace = add(Subrace, "hill-dwarf", race: race)
    trait = add(Trait, "ancestry")
    subtrait = add(Trait, "blue", parent_trait: trait)

    # Give each class one dependent with no children so a cascade cannot hit another restriction.
    subclass_class = add(CatalogClass, "druid", hit_die: 8)
    add(Subclass, "circle-of-the-land", catalog_class: subclass_class)
    feature_class = add(CatalogClass, "barbarian", hit_die: 12)
    class_feature = add(Feature, "rage", class_id: feature_class.id, level: 1)

    assert_equal parent, child.reload.parent_feature

    assert_equal trait, subtrait.reload.parent_trait

    assert_equal [ subclass ], catalog_class.subclasses.to_a

    assert_equal [ class_feature ], feature_class.features.to_a

    assert_equal [ child, parent ].sort_by(&:id), subclass.features.order(:id).to_a

    assert_equal [ subrace ], race.subraces.to_a

    [ @source, subclass_class, feature_class, subclass, parent, race, trait ].each do |row|
      error = reject_write(ActiveRecord::StatementInvalid) { row.delete }

      assert_instance_of PG::RestrictViolation, error.cause
    end
  end

  test "removing equipment and its primary category preserves rows with optional targets" do
    category = add(EquipmentCategory, "weapons")
    sword = add(Equipment, "equipment/longsword", equipment_category: category)
    sword_training = add(Proficiency, "longsword", category: "weapon", equipment: sword)
    weapon_training = add(Proficiency, "weapons", category: "weapon", equipment_category: category)

    assert_equal category, sword.reload.equipment_category

    assert_equal sword, sword_training.reload.equipment

    assert_equal category, weapon_training.reload.equipment_category

    category.delete

    assert_nil sword.reload.equipment_category

    assert_nil weapon_training.reload.equipment_category

    sword.delete

    assert_nil sword_training.reload.equipment
  end

  private

  def add(model, key, **attributes)
    model.create!({ external_key: key, name: key, content_source: @source }.merge(attributes))
  end

  def reject_write(error)
    assert_raises(error) do
      ApplicationRecord.transaction(requires_new: true) { yield }
    end
  end
end
