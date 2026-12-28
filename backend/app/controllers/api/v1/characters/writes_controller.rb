module Api
  module V1
    module Characters
      # What every change to a sheet shares. contracts/character-sheet/README.md has the requests, and the
      # order in which refusals are checked.
      #
      # An action checks the shape of its own body first, calling refuse_malformed when it's wrong, and then
      # makes the change in write_sheet. A change this sheet doesn't allow raises CharacterWrite::Invalid there.
      class WritesController < ApplicationController
        include CharacterSheets

        before_action :set_character, :require_lock_version

        rescue_from CharacterWrite::Invalid do |error|
          render json: { error: { code: "invalid_input", message: error.message } }, status: :unprocessable_content
        end

        rescue_from ActiveRecord::StaleObjectError do
          render json: { error: { code: "stale_version" } }, status: :conflict
        end

        private

        def set_character
          @character = find_exact(Current.user.characters, params[:character_id])
        end

        def require_lock_version
          refuse_malformed unless params[:lock_version].is_a?(Integer)
        end

        # The app can't send a malformed body, so one sentence covers every kind.
        def refuse_malformed
          raise CharacterWrite::Invalid, "That change couldn't be read. Reload the sheet and try again."
        end

        # Makes the change and answers with the whole saved sheet. The block gets what CharacterWrite.call yields.
        def write_sheet(&change)
          CharacterWrite.call(@character, params[:lock_version], &change)
          render_sheet(params[:character_id])
        end
      end
    end
  end
end
