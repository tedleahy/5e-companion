class SheetActions
  # Feature action text depends on class levels rather than total level. The Character tab's
  # SheetFeatures owns the order and the lines both tabs show.
  class FeatureRules
    # @param sheet [CharacterSheet] - The sheet read whose features, classes, casting and resources to use.
    def initialize(sheet)
      @sheet = sheet
      @features = sheet.features
    end

    # Features follow the Character tab's groups, class before its subclass.
    def order(row)
      @positions ||= @features.display_positions
      @positions.fetch(row.id)
    end

    # @param key [String] - Resource key, such as second_wind.
    # @param row [CharacterFeature] - The feature row whose class owns the pool.
    # @return [Hash, nil] - That pool's row from SheetResources, or nil when the feature's class has none.
    def pool(key, row)
      @sheet.resources.pool(key, @features.owner(row))
    end

    # Several different actions can spend the same class pool.
    def disabled?(key, row)
      pool_key = case key
      when "action-surge-1-use" then "action_surge"
      when "second-wind" then "second_wind"
      when "channel-divinity-turn-undead", "channel-divinity-preserve-life" then "channel_divinity"
      end
      pool_key && @sheet.resources.disabled_pool?(pool_key, @features.owner(row))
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
      when "action-surge-1-use" then remaining("action_surge", row, "One extra action")
      when "second-wind"
        # Actions shows what's left instead of the rest.
        heal = @features.rule_summary(key)&.delete_suffix(", short rest")
        remaining("second_wind", row, heal) if heal
      when "portent" then remaining(key, row, row.description&.delete_suffix(", long rest"))
      when "cunning-action" then row.feature.summary&.delete_suffix(" as a bonus action")
      else row.feature.summary
      end
    end

    private

    def remaining(key, row, text)
      resource = pool(key, row)
      return text unless resource

      [ text, "#{resource[:current]} of #{resource[:maximum] || "?"} left" ].compact.join(", ")
    end

    def turn_undead
      dc = cleric_save_dc
      save = dc ? "Wis save #{dc}" : "Wis save"
      cr = @sheet.classes.destroy_undead_cr
      cr ? "#{save}, destroys CR #{SheetText.challenge_rating(cr)} and below" : save
    end

    def cleric_save_dc
      cleric = @sheet.classes.srd_class("cleric")
      return unless cleric

      @sheet.casting.spellcasting.find { |card| card[:id] == "class-#{cleric.id}" }&.dig(:save_dc, :value)
    end
  end
end
