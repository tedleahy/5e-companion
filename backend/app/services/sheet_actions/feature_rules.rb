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

    # @param key [String] - Resource key, such as second_wind.
    # @return [Hash, nil] - That resource's row from SheetResources, or nil when the sheet has none.
    def pool(key)
      resource = @character.character_resources.find { |row| row.key == key }
      @resources.resources.find { |row| row[:id] == resource.id.to_s } if resource
    end

    # @param key [String] - SRD feature key. SheetActions maps older tiers onto one key first, such as
    #   channel-divinity-2-rest onto channel-divinity-turn-undead.
    # @param row [CharacterFeature] - The feature row the action comes from.
    # @return [String, nil] - The action's line: the Character tab's line, plus what's left where the
    #   feature has its own uses.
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
      dc = cleric_save_dc
      save = dc ? "Wis save #{dc}" : "Wis save"
      cr = best_destroy_undead_cr
      cr ? "#{save}, destroys CR #{cr} and below" : save
    end

    def cleric_save_dc
      cleric = @resources.srd_class("cleric")
      return unless cleric

      @casting.spellcasting.find { |card| card[:id] == "class-#{cleric.id}" }&.dig(:save_dc, :value)
    end

    # A sheet can keep older Destroy undead rows after leveling up, so take the highest CR.
    def best_destroy_undead_cr
      @keys.filter_map { |key| key[/\Adestroy-undead-cr-(.+)-or-below\z/, 1]&.tr("-", "/") }.max_by(&:to_r)
    end
  end
end
