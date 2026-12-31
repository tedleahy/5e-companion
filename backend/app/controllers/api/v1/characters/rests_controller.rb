module Api
  module V1
    module Characters
      class RestsController < WritesController
        before_action :require_rest

        def preview
          outcome = nil
          # For the lock and version check. A preview changes nothing, so this adds no version.
          CharacterWrite.call(@character, body_params[:lock_version]) do |character, _rows|
            outcome = rest(character).preview
          end
          render json: outcome
        end

        def create
          write_sheet { |character, rows| rest(character).take(rows) }
        end

        private

        def rest(character)
          return ShortRest.new(character, body_params[:hit_dice]) if body_params[:length] == "short"

          LongRest.new(character, *body_params.values_at(:recovery, :ate_and_drank))
        end

        def require_rest
          valid = case body_params[:length]
          when "short"
            spends = body_params[:hit_dice]
            spends.is_a?(Array) && spends.all? { |spend| spend?(spend) }
          when "long" then long_rest?
          end
          refuse_malformed unless valid
        end

        # Null is an answer of its own for both fields, so a missing one is a mistake.
        def long_rest?
          return false unless body_params.key?(:recovery) && body_params.key?(:ate_and_drank)

          # From the raw body, because Rails drops nulls from the lists in body_params.
          split = JSON.parse(request.raw_post)["recovery"]
          answer = body_params[:ate_and_drank]
          [ nil, true, false ].include?(answer) && (split.nil? || (split.is_a?(Array) && split.all? { |row| share?(row) }))
        end

        # One pool's part of the recovered dice. A pool can get none.
        def share?(row)
          return false unless row.is_a?(Hash)

          id, count = row.values_at("resource_id", "count")
          id.is_a?(String) && count.is_a?(Integer) && !count.negative?
        end

        # Checks only the shape. Which rolls are possible depends on the pool, so ShortRest checks those.
        def spend?(spend)
          return false unless spend.is_a?(Hash)

          id, count, faces, total = spend.values_at("resource_id", "count", "faces", "total")
          return false unless id.is_a?(String) && count.is_a?(Integer) && count.positive?

          case [ faces, total ]
          in [ nil, nil | Integer ] then true
          in [ Array, nil ] then faces.size == count && faces.all?(Integer)
          else false
          end
        end
      end
    end
  end
end
