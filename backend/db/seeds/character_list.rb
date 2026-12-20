# Loads the development dataset used by the character list mockup.
# Idempotent: rows are found by natural keys and updated, so `db:seed` can run
# repeatedly without duplicating records.
# Associations omitted from this dataset are preserved on reruns.

raise "Character-list demo seeds are local only" unless Rails.env.local?

demo_token = "dev-character-list-token"
demo_password = "demo-password"

demo = nil
ActiveRecord::Base.transaction do
  demo = User.find_or_initialize_by(email: "demo@example.test")
  demo.update!(password: demo_password)
  demo.sessions.find_or_initialize_by(
    token_digest: Digest::SHA256.hexdigest(demo_token)
  ).update!(expires_at: nil)

  # A second account whose character must never appear in the demo user's list.
  other = User.find_or_initialize_by(email: "other@example.test")
  other.update!(password: "other-password")

  users = { "demo" => demo, "other" => other }
  # Each character's file holds what the list shows under `list`. The four full sheets add the rest,
  # which db/seeds.rb applies once the SRD is imported. This order fixes their IDs on a fresh database.
  characters = %w[thorn alarra vesper brenna mudge kethra orik].map do |file|
    seed = YAML.safe_load_file(File.join(__dir__, "#{file}.yml"), symbolize_names: true)
    seed.fetch(:list).merge(name: seed.fetch(:name), user: users.fetch(seed.fetch(:user, "demo")))
  end

  characters.each do |data|
    character = data.fetch(:user).characters.find_or_initialize_by(name: data[:name])
    character.update!(
      { rules_version: "2014", temporary_hit_points: 0 }
        .merge(data.except(:user, :classes, :resources, :features, :effects))
    )

    data[:classes].each_with_index do |class_data, position|
      character.character_classes
        .find_or_initialize_by(position: position)
        .update!(class_data)
    end

    data.fetch(:resources, []).each do |resource_data|
      class_name = resource_data[:class_name]
      character_class = class_name && character.character_classes.find_by!(name: class_name)

      character.character_resources
        .find_or_initialize_by(key: resource_data[:key], character_class: character_class)
        .update!(resource_data.except(:class_name))
    end

    data.fetch(:features, []).each_with_index do |feature_data, position|
      # Match the old title-case name so repeat seeds keep the same feature ID.
      character.character_features
        .where("LOWER(name) = ?", feature_data[:name].downcase).first_or_initialize
        .update!(feature_data.merge(position: position, state: {}))
    end

    data.fetch(:effects, []).each do |effect_data|
      effect = character.character_effects.find_or_initialize_by(effect_key: effect_data[:effect_key])
      if effect_data[:is_concentration]
        other_effects = character.character_effects.where.not(effect_key: effect.effect_key)
        next if other_effects.exists?(is_concentration: true)

        effect.source_instance_key ||= SecureRandom.uuid
      end
      effect.update!(effect_data.merge(state: {}))
    end
  end

  kethra = demo.characters.find_by!(name: "Kethra Ironsong")
  draft_state = {
    from_level: 3,
    to_level: 4,
    completed_choices: 3,
    total_choices: 5,
    next_step: "ability_score_or_feat",
  }
  demo.character_drafts.find_or_initialize_by(character: kethra).update!(
    kind: "level_up",
    base_character_lock_version: kethra.lock_version,
    state: draft_state
  )
end

puts "Seeded demo@example.test with #{demo.characters.count} characters."
puts "Development bearer token: #{demo_token}"
