class SheetActions
  # Feature action text depends on class levels rather than total level.
  class FeatureRules
    def initialize(character, resources, casting, keys)
      @character = character
      @classes = character.character_classes.index_by { |klass| resources.srd_class_key(klass) }
      @resources = resources
      @casting = casting
      @keys = keys
    end

    # Keep each class together with its subclass, including manual subclass features.
    def order(row)
      origin = row.origins.first
      klass = row.feature&.catalog_class || row.feature&.subclass&.catalog_class
      owner = @classes[klass&.external_key || origin&.dig("source", "external_key")]
      owner ||= @character.character_resources.find { |resource| resource.name == row.name }&.character_class
      group = %w[class subclass race subrace background feat].index(origin&.dig("kind")) || 6
      [ owner&.position || Float::INFINITY, group, row.position, row.id ]
    end

    def pool(key)
      resource = @character.character_resources.find { |row| row.key == key }
      @resources.resources.find { |row| row[:id] == resource.id.to_s } if resource
    end

    def summary(key, row)
      case key
      when "channel-divinity-turn-undead" then turn_undead
      when "channel-divinity-preserve-life"
        level = @classes["cleric"]&.level
        "Heal #{5 * level} hit points, split within 30 ft" if level
      when "dark-ones-blessing"
        level = @classes["warlock"]&.level
        modifier = SheetAbilities.new(@character).modifier("cha")
        "#{[ 1, level + modifier ].max} temporary hit points after dropping a foe" if level && modifier
      when "sneak-attack"
        level = @classes["rogue"]&.level
        "#{(level + 1).div(2)}d6 extra, once a turn" if level
      when "action-surge-1-use", "action-surge-2-uses" then remaining("action_surge", "One extra action")
      when "second-wind"
        level = @classes["fighter"]&.level
        remaining("second_wind", "Heal 1d10+#{level}") if level
      when "portent" then remaining(key, row.description&.delete_suffix(", long rest"))
      when "cunning-action" then row.feature.summary&.delete_suffix(" as a bonus action")
      else row.feature.summary
      end
    end

    private

    def remaining(key, text)
      resource = pool(key)
      return text unless resource

      [ text, "#{resource[:current]} of #{resource[:maximum] || "?"} left" ].compact.join(", ")
    end

    def turn_undead
      cleric = @classes["cleric"]
      card = @casting.spellcasting.find { |source| source[:id] == "class-#{cleric.id}" } if cleric
      dc = card&.dig(:save_dc, :value)
      text = dc ? "Wis save #{dc}" : "Wis save"
      cr = @keys.filter_map { |key| key[/\Adestroy-undead-cr-(.+)-or-below\z/, 1] }.max
      cr ? "#{text}, destroys CR #{cr.tr("-", "/")} and below" : text
    end
  end
end
