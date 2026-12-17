require "test_helper"

class CatalogMembershipsTest < ActiveSupport::TestCase
  setup do
    @source = ContentSource.create!(name: "System Reference Document", source_type: "official")
    @catalog_class = add(CatalogClass, "wizard", hit_die: 6)
    @subclass = add(Subclass, "evocation", catalog_class: @catalog_class)
    @spell = add(Spell, "fireball", level: 3, school: "evocation")
    @race = add(Race, "dwarf", walking_speed: 25, size: "medium")
    @subrace = add(Subrace, "hill-dwarf", race: @race)
    @quick = add(Trait, "quick")
    @tough = add(Trait, "tough")
    @category = add(EquipmentCategory, "weapons")
    @item = add(Equipment, "equipment/dagger")
  end

  test "spell lists and equipment membership can be traversed in both directions" do
    ClassSpell.create!(catalog_class: @catalog_class, spell: @spell)
    SubclassSpell.create!(subclass: @subclass, spell: @spell)
    EquipmentCategoryMember.create!(equipment_category: @category, equipment: @item)

    assert_equal [ @spell ], @catalog_class.spells.to_a

    assert_equal [ @spell ], @subclass.spells.to_a

    assert_equal [ @catalog_class ], @spell.catalog_classes.to_a

    assert_equal [ @subclass ], @spell.subclasses.to_a

    assert_equal [ @item ], @category.equipment.to_a

    assert_equal [ @category ], @item.categories.to_a
  end

  test "ancestry traits use the positions of their grants and can be followed in reverse" do
    RaceTrait.create!(race: @race, trait: @quick, position: 1)
    RaceTrait.create!(race: @race, trait: @tough, position: 0)
    SubraceTrait.create!(subrace: @subrace, trait: @tough, position: 1)
    SubraceTrait.create!(subrace: @subrace, trait: @quick, position: 0)

    assert_equal [ @tough, @quick ], @race.traits.to_a

    assert_equal [ @quick, @tough ], @subrace.traits.to_a

    assert_equal [ @race ], @tough.races.to_a

    assert_equal [ @subrace ], @quick.subraces.to_a

    [ RaceTrait, SubraceTrait ].each do |model|
      reject_membership(ActiveRecord::CheckViolation) do
        model.where(position: 0).update_all(position: -1)
      end
    end
  end

  test "membership pairs are primary keys and either target can be deleted" do
    catalog_class = add(CatalogClass, "sorcerer", hit_die: 6)
    race = add(Race, "human", walking_speed: 30, size: "medium")

    [
      [ ClassSpell, { catalog_class: catalog_class, spell: @spell }, [ :class_id, :spell_id ] ],
      [ SubclassSpell, { subclass: @subclass, spell: @spell }, [ :subclass_id, :spell_id ] ],
      [ RaceTrait, { race: race, trait: @quick, position: 0 }, [ :race_id, :trait_id ] ],
      [ SubraceTrait, { subrace: @subrace, trait: @tough, position: 0 }, [ :subrace_id, :trait_id ] ],
      [ EquipmentCategoryMember, { equipment_category: @category, equipment: @item }, [ :equipment_category_id, :equipment_id ] ],
    ].each do |model, attributes, key|
      link = model.create!(**attributes)

      assert_equal key.map(&:to_s), model.primary_key

      reject_membership(ActiveRecord::RecordNotUnique) { model.insert!(link.attributes) }

      # Exercise both foreign keys independently without removing the setup shared by other links.
      attributes.values.grep(ApplicationRecord).each do |target|
        ApplicationRecord.transaction(requires_new: true) do
          target.class.find(target.id).delete

          assert_not model.exists?(link.attributes.slice(*model.primary_key))

          raise ActiveRecord::Rollback
        end
      end
    end
  end

  private

  def add(model, key, **attributes)
    model.create!(content_source: @source, external_key: key, name: key, **attributes)
  end

  def reject_membership(error)
    assert_raises(error) do
      ApplicationRecord.transaction(requires_new: true) { yield }
    end
  end
end
