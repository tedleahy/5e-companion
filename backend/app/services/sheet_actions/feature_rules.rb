class SheetActions
  # Feature action text depends on class levels rather than total level. The Character tab's
  # SheetFeatures owns the order and the lines both tabs show.
  class FeatureRules
    def initialize(character, resources, casting, keys)
      @character = character
      @resources = resources
      @casting = casting
      @keys = keys
      @features = SheetFeatures.new(character, resources: resources)
    end

    # Features follow the Character tab's groups, class before its subclass.
    def order(row)
      @positions ||= @features.display_positions
      @positions.fetch(row.id)
    end

    def pool(key)
      resource = @character.character_resources.find { |row| row.key == key }
      @resources.resources.find { |row| row[:id] == resource.id.to_s } if resource
    end

    def summary(key, row)
      case key
      when "channel-divinity-turn-undead" then turn_undead
      when "channel-divinity-preserve-life", "dark-ones-blessing", "sneak-attack" then @features.rule_summary(key)
      when "action-surge-1-use" then remaining("action_surge", "One extra action")
      when "second-wind"
        # Actions shows what's left instead of the rest.
        heal = @features.rule_summary(key)&.delete_suffix(", short rest")
        remaining("second_wind", heal) if heal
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
      cleric = @resources.srd_class("cleric")
      card = @casting.spellcasting.find { |source| source[:id] == "class-#{cleric.id}" } if cleric
      dc = card&.dig(:save_dc, :value)
      text = dc ? "Wis save #{dc}" : "Wis save"
      cr = @keys.filter_map { |key| key[/\Adestroy-undead-cr-(.+)-or-below\z/, 1]&.tr("-", "/") }.max_by(&:to_r)
      cr ? "#{text}, destroys CR #{cr} and below" : text
    end
  end
end
