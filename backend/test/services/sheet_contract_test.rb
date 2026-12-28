require "test_helper"
require "support/sheet_examples"

# Checks the shared write examples against today's reader. Each write's own tests send its requests.
class SheetContractTest < ActiveSupport::TestCase
  include SheetExamples

  setup { capture_io { load Rails.root.join("db/seeds.rb") } }

  test "the fixed conditions match the SRD in order, without Exhaustion" do
    srd = JSON.parse(Rails.root.join("../srd-json-files/5e-SRD-Conditions.json").read)
    expected = srd.reject { |row| row["index"] == "exhaustion" }.map { |row| row.values_at("index", "name") }

    assert_equal expected, CONDITIONS.map { |row| row.values_at("key", "name") }

    ending = CONDITIONS.select { |row| row["ends_concentration"] }.pluck("key")
    assert_equal %w[incapacitated paralyzed petrified stunned unconscious], ending
  end

  # One test for every file, because loading the seeds is most of its time.
  test "Rails can hold and read every sheet in the write examples" do
    FILES.flat_map { |file| write_examples(file) }.each do |example|
      ActiveRecord::Base.transaction do
        prepared = prepare_example(example)
        assert_sheet example.fetch("before"), prepared.character, "#{example["name"]}: before"

        if example["after"]
          store_sheet(prepared.character, example["after"], prepared.ids)
          assert_sheet example["after"], prepared.character, "#{example["name"]}: after"
        end
        raise ActiveRecord::Rollback
      end
    end
  end

  test "a prepared request names the seeded rows" do
    example = write_examples("rest").find { |row| row["name"].include?("both of Vesper's pools") }
    prepared = prepare_example(example)
    pools = prepared.character.character_resources.where(key: "hit_dice").index_by(&:name)

    assert_equal "POST", prepared.verb

    assert_equal "/api/v1/characters/#{prepared.character.id}/rest", prepared.path

    assert_equal [ pools["Wizard hit dice"].id.to_s, pools["Rogue hit dice"].id.to_s ],
      prepared.body.fetch("hit_dice").pluck("resource_id")

    assert_equal prepared.body.fetch("hit_dice").pluck("resource_id"),
      prepared.preview.fetch("spending").fetch("spends").pluck("resource_id")
  end

  test "a prepared request keeps what the player typed, even when it reads like an id" do
    example = write_examples("notes").first
    example["request"]["body"]["notes"] = "brenna"

    assert_equal "brenna", prepare_example(example).body.fetch("notes")
  end

  private

  # Compares only the parts that differ, so a failure shows nothing else.
  def assert_sheet(expected, character, message)
    actual = JSON.parse(CharacterSheet.new(Character.find(character.id)).to_h.to_json)
    # Until 3.1d reads conditions in the contract's shape, the reader can't answer with them.
    expected, actual = [ expected, actual ].map { |sheet| normalize_sheet(sheet.except("conditions")) }
    changed = expected.keys.reject { |key| expected[key] == actual[key] }

    assert_equal expected.slice(*changed), actual.slice(*changed), message
  end
end
