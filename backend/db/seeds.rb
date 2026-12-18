# Keep this file short. Each dataset lives in db/seeds/ and is idempotent, so
# `bin/rails db:seed` can be run repeatedly.

require_relative "seeds/character_sheet"
require_relative "seeds/homebrew"

Character.transaction do
  load Rails.root.join("db/seeds/character_list.rb")
  source = SrdImporter.new.call
  demo = User.find_by!(email: "demo@example.test")
  DemoHomebrew.seed(demo.homebrew_source)
  %w[brenna alarra thorn vesper].each do |name|
    data = YAML.safe_load_file(Rails.root.join("db/seeds/#{name}.yml"))
    CharacterSheetSeed.new(demo.characters.find_by!(name: data.fetch("name")), source).apply(data)
  end
end
