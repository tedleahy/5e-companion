module Api
  module V1
    module Characters
      class RestsController < WritesController
        before_action :require_short_rest

        def preview
          outcome = nil
          # For the lock and version check. A preview changes nothing, so this adds no version.
          CharacterWrite.call(@character, body_params[:lock_version]) do |character, _rows|
            outcome = ShortRest.new(character, body_params[:hit_dice]).preview
          end
          render json: outcome
        end

        def create
          write_sheet { |character, rows| ShortRest.new(character, body_params[:hit_dice]).take(rows) }
        end

        private

        # A long rest is refused here as an unknown length until step 3.4b adds it.
        def require_short_rest
          spends = body_params[:hit_dice]
          refuse_malformed unless body_params[:length] == "short" && spends.is_a?(Array) && spends.all? { |spend| spend?(spend) }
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
