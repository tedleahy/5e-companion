module Api
  module V1
    module Characters
      class HitPointsController < WritesController
        # The least each kind of change accepts. Setting temporary hit points to 0 clears them.
        MIN_AMOUNTS = { "damage" => 1, "heal" => 1, "set_temporary" => 0 }.freeze

        def create
          kind, amount = body_params.values_at(:kind, :amount)
          minimum = MIN_AMOUNTS[kind]
          refuse_malformed unless minimum && amount.is_a?(Integer) && (minimum..MAX_AMOUNT).cover?(amount)

          write_sheet do |character, rows|
            hit_points = HitPoints.new(character, rows)
            case kind
            when "damage" then hit_points.damage(amount)
            when "heal" then hit_points.heal(amount)
            when "set_temporary" then character.temporary_hit_points = amount
            end
          end
        end
      end
    end
  end
end
