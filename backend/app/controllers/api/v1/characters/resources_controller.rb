module Api
  module V1
    module Characters
      class ResourcesController < WritesController
        def update
          current = body_params[:current]
          refuse_malformed unless current.is_a?(Integer) && (0..MAX_INTEGER).cover?(current)

          resource_id = request.path_parameters[:resource_id]
          write_sheet do |character, rows|
            pool = SheetResources.new(CharacterSheet.new(character)).resources.find { |row| row[:id] == resource_id }
            raise NotFound unless pool
            raise CharacterWrite::Invalid, "#{pool[:name]} has unlimited uses." if pool[:unlimited]
            if pool[:maximum] && current > pool[:maximum]
              raise CharacterWrite::Invalid,
                "#{pool[:name]} has #{pool[:maximum]} #{"use".pluralize(pool[:maximum])} at most."
            end

            resource = character.character_resources.find { |row| row.id.to_s == pool[:id] }
            resource.current = current
            rows.save(resource)
          end
        end
      end
    end
  end
end
