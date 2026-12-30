module Api
  module V1
    module Characters
      # One change at a time to inspiration, exhaustion, a condition or concentration. Each kind is a method.
      class StatusController < WritesController
        def update
          case body_params[:kind]
          when "set_inspiration" then set_inspiration
          when "set_exhaustion" then set_exhaustion
          when "add_condition" then add_condition
          when "add_custom_condition" then add_custom_condition
          when "set_condition_end" then set_condition_end
          when "count_down_round" then count_down_round
          when "remove_condition" then remove_condition
          when "end_concentration" then end_concentration
          else refuse_malformed
          end
        end

        private

        def set_inspiration
          inspiration = body_params[:inspiration]
          refuse_malformed unless [ true, false ].include?(inspiration)

          write_sheet { |character| character.inspiration = inspiration }
        end

        def set_exhaustion
          level = body_params[:level]
          refuse_malformed unless level.is_a?(Integer) && (0..6).cover?(level)

          write_sheet do |character, rows|
            effect = character.character_effects.find { |row| row.state.key?("level") }
            if level.positive?
              effect ||= new_effect(character, name: "Exhaustion", condition: Condition.srd("exhaustion"))
              # A text key, as Postgres returns it. A symbol would count as a change every time.
              effect.state = { "level" => level }
              rows.save(effect)
            elsif effect
              EffectExpiry.new(character).end_effects(rows, [ effect ])
            end
          end
        end

        def add_condition
          condition = Condition.srd(body_params[:key])
          # Exhaustion is in the catalog too, but it has levels and a kind of its own.
          refuse_malformed if condition.nil? || condition.external_key == "exhaustion"

          add_effect(name: condition.name, condition: condition)
        end

        def add_custom_condition
          name = body_params[:name]
          refuse_malformed unless name.is_a?(String)
          refuse_hidden_character(name)
          raise CharacterWrite::Invalid, "Give the condition a name." if name.blank?

          add_effect(name: name.squish)
        end

        def add_effect(**attributes)
          ends = end_attributes
          write_sheet do |character, rows|
            EffectExpiry.new(character).add(rows, new_effect(character, **attributes, **ends))
          end
        end

        # An effect from the player, because `source_kind` starts as "manual".
        def new_effect(character, **attributes)
          character.character_effects.new(effect_key: SecureRandom.uuid, **attributes)
        end

        def set_condition_end
          ends = end_attributes
          change_condition { |effect, rows| rows.save(effect.tap { effect.assign_attributes(ends) }) }
        end

        # The end choice in the body, as an effect stores it. Every column is there, so it replaces another choice.
        def end_attributes
          ends = body_params[:ends]
          refuse_malformed unless ends.is_a?(Hash)

          kind, rounds = ends.values_at(:kind, :rounds)
          if kind == "rounds" && rounds.is_a?(Integer) && (1..MAX_INTEGER).cover?(rounds)
            return { expiry_triggers: [], remaining_rounds: rounds, rounds_tick_on: "end_of_target_turn" }
          end

          triggers = SheetConditions::END_TRIGGERS[kind]
          refuse_malformed unless triggers && rounds.nil?
          { expiry_triggers: triggers, remaining_rounds: nil, rounds_tick_on: nil }
        end

        def count_down_round
          change_condition do |effect, rows, expiry|
            rounds = effect.remaining_rounds
            raise CharacterWrite::Invalid, "#{effect.name} doesn't end after a number of rounds." unless rounds
            next expiry.end_effects(rows, [ effect ]) if rounds == 1

            effect.remaining_rounds = rounds - 1
            rows.save(effect)
          end
        end

        def remove_condition
          change_condition { |effect, rows, expiry| expiry.end_effects(rows, [ effect ]) }
        end

        # Changes the condition the body names, if it's the player's own.
        #
        # @yieldparam effect [CharacterEffect] - The effect to change or end.
        # @yieldparam rows [CharacterWrite] - The write that saves or removes it.
        # @yieldparam expiry [EffectExpiry] - Ends it.
        def change_condition
          id = effect_id
          write_sheet do |character, rows|
            # Looked up in what the sheet shows, so the player can change exactly the conditions it calls theirs.
            # Exhaustion and the spell being concentrated on aren't in there.
            shown = SheetConditions.new(character).conditions.flat_map { |entry| entry[:effects] }.find { |row| row[:id] == id }
            case shown&.fetch(:source)
            when "player" then yield character.character_effects.find(id), rows, EffectExpiry.new(character)
            when "zero_hit_points"
              raise CharacterWrite::Invalid, "Unconscious stays until hit points rise above 0."
            when "other" then raise CharacterWrite::Invalid, "Only conditions you added can be changed here."
            else raise CharacterWrite::Invalid, "That condition has already ended."
            end
          end
        end

        def end_concentration
          id = effect_id
          write_sheet do |character, rows|
            spell = character.character_effects.find(&:is_concentration)
            unless spell && spell.id.to_s == id
              raise CharacterWrite::Invalid, "Concentration on that spell has already ended."
            end

            EffectExpiry.new(character).end_effects(rows, [ spell ])
          end
        end

        def effect_id
          id = body_params[:effect_id]
          refuse_malformed unless id.is_a?(String)
          id
        end
      end
    end
  end
end
