require "test_helper"

class CatalogCharacterLinksTest < ActiveSupport::TestCase
  setup do
    @owner = User.create!(email: "homebrew@example.test", password: "a-password")
    @source = @owner.homebrew_source
    @character = characters(:one)
    @spell = add(Spell, "Frostbite", level: 0, school: "evocation")
  end

  test "the database clears all catalog links while keeping saved character details" do
    race = add(Race, "Dwarf", walking_speed: 25, size: "medium")
    subrace = add(Subrace, "Hill dwarf", race: race)
    catalog_class = add(CatalogClass, "Wizard", hit_die: 6)
    subclass = add(Subclass, "Evocation", catalog_class: catalog_class)
    feature = add(Feature, "Sculpt spells", subclass: subclass, level: 2)
    trait = add(Trait, "Stonecunning")
    item = add(Equipment, "Lantern")
    proficiency = add(Proficiency, "Arcana", category: "skill", ability: "int")
    language = add(Language, "Dwarvish", language_type: "Standard")
    condition = add(Condition, "Poisoned")

    @character.update!(race: race, race_name: "Saved ancestry", subrace: subrace, subrace_name: "Saved subrace")
    class_row = @character.character_classes.create!(catalog_class: catalog_class, name: "Saved class",
      subclass: subclass, subclass_name: "Saved subclass", level: 2, position: 0)
    feature_row = @character.character_features.create!(feature: feature, name: "Saved feature")
    trait_row = @character.character_features.create!(trait: trait, name: "Saved trait")
    spell_row = spell_path
    item_row = @character.character_items.create!(equipment: item, name: "Saved item")
    proficiency_row = @character.character_proficiencies.create!(
      proficiency: proficiency, name: "Saved skill", rank: "proficient", category: "skill")
    language_row = @character.character_languages.create!(language: language, name: "Saved language")
    effect_row = @character.character_effects.create!(condition: condition, effect_key: "venom", name: "Saved condition")

    # Delete dependents first where the relationship between catalog rows is restricted.
    [
      [ @character, :subrace, subrace, :subrace_name, "Saved subrace" ],
      [ @character, :race, race, :race_name, "Saved ancestry" ],
      [ feature_row, :feature, feature, :name, "Saved feature" ],
      [ trait_row, :trait, trait, :name, "Saved trait" ],
      [ class_row, :subclass, subclass, :subclass_name, "Saved subclass" ],
      [ class_row, :catalog_class, catalog_class, :name, "Saved class" ],
      [ spell_row, :spell, @spell, :name, "Saved spell" ],
      [ item_row, :equipment, item, :name, "Saved item" ],
      [ proficiency_row, :proficiency, proficiency, :name, "Saved skill" ],
      [ language_row, :language, language, :name, "Saved language" ],
      [ effect_row, :condition, condition, :name, "Saved condition" ],
    ].each do |row, association, target, label, name|
      assert_equal target, row.reload.public_send(association)

      target.delete

      foreign_key = row.class.reflect_on_association(association).foreign_key

      assert_nil row.reload[foreign_key]

      assert_equal name, row.public_send(label)
    end

    assert_equal "Original Frostbite", spell_row.origins.first.fetch("source").fetch("name")
  end

  test "undoing the conditions migration drops the links, so it can run again" do
    require Rails.root.join("db/migrate/20261228090000_create_conditions")
    effect = @character.character_effects.create!(condition: add(Condition, "Poisoned"), effect_key: "venom", name: "Venom")
    migration = CreateConditions.new
    migration.suppress_messages { %i[down up].each { |direction| migration.migrate(direction) } }

    assert_nil effect.reload.condition_id

    assert_equal "Venom", effect.name
  end

  test "deleting an account removes its homebrew hierarchy and keeps references on other sheets" do
    assert_homebrew_cleanup(&:delete)
  end

  test "destroying an account through Rails removes its homebrew hierarchy and keeps references on other sheets" do
    assert_homebrew_cleanup(&:destroy!)
  end

  test "the account deletion trigger covers every table that references a content source" do
    ContentSource.with_connection do |connection|
      tables = connection.select_values(<<~SQL)
        SELECT DISTINCT conrelid::regclass::text AS table_name
        FROM pg_constraint
        WHERE contype = 'f' AND confrelid = 'content_sources'::regclass
        ORDER BY table_name
      SQL
      trigger_function = connection.select_value(<<~SQL).to_s
        SELECT pg_get_functiondef(tgfoid)
        FROM pg_trigger
        WHERE tgrelid = 'users'::regclass AND tgname = 'delete_owned_catalog_before_account'
      SQL

      missing_tables = tables.reject do |table|
        trigger_function.match?(/^\s*DELETE\s+FROM\s+#{Regexp.escape(table)}\s+WHERE\b/i)
      end

      assert_empty missing_tables, "Add #{missing_tables.join(', ')} to the account deletion trigger."
    end
  end

  private

  def assert_homebrew_cleanup
    official = ContentSource.create!(name: "System Reference Document", source_type: "official")
    shared_spell = Spell.create!(content_source: official, external_key: "shared",
      name: "Shared spell", level: 0, school: "evocation")
    catalog_class = add(CatalogClass, "Wizard", hit_die: 6)
    subclass = add(Subclass, "Evocation", catalog_class: catalog_class)
    feature = add(Feature, "Sculpt spells", subclass: subclass, level: 2)
    add(Feature, "Sculpt more spells", subclass: subclass, parent_feature: feature, level: 4)
    trait = add(Trait, "Ancestry")
    add(Trait, "Blue", parent_trait: trait)
    race = add(Race, "Dwarf", walking_speed: 25, size: "medium")
    subrace = add(Subrace, "Hill dwarf", race: race)
    SubraceTrait.create!(subrace: subrace, trait: trait, position: 0)
    ClassSpell.create!(catalog_class: catalog_class, spell: shared_spell)
    category = add(EquipmentCategory, "Lanterns")
    item = add(Equipment, "Lantern", equipment_category: category)
    add(Proficiency, "Lantern training", category: "tool", equipment: item)
    add(Language, "Dwarvish", language_type: "Standard")
    add(Condition, "Hexed")
    spell_row = spell_path

    yield @owner

    assert_not ContentSource.exists?(@source.id)

    [
      CatalogClass, Subclass, Feature, Trait, Race, Subrace, Spell,
      Equipment, EquipmentCategory, Proficiency, Language, Condition,
    ].each do |model|
      assert_not model.exists?(content_source: @source)
    end

    assert_not SubraceTrait.exists?(subrace_id: subrace.id)

    assert_not ClassSpell.exists?(class_id: catalog_class.id)

    assert_equal official, shared_spell.reload.content_source

    assert_nil spell_row.reload.spell_id

    assert_equal "Saved spell", spell_row.name

    assert_equal "Original Frostbite", spell_row.origins.first.fetch("source").fetch("name")
  end

  def add(model, name, **attributes)
    model.create!(content_source: @source, name: name, **attributes)
  end

  def spell_path
    @character.character_spells.create!(spell_id: @spell.id, name: "Saved spell", access_key: "manual:frostbite",
      origins: [ {
        "kind" => "manual",
        "grant_key" => "manual:frostbite",
        "source" => {
          "content_type" => "spell",
          "external_key" => @spell.external_key,
          "source_key" => @source.reference_key,
          "name" => "Original Frostbite",
        },
      } ])
  end
end
