module Api
  module V1
    module Characters
      # What every change to a sheet shares. contracts/character-sheet/README.md has the requests, and the
      # order in which refusals are checked.
      #
      # An action checks the shape of its own body_params first, calling refuse_malformed when it's wrong, and
      # then makes the change in write_sheet. A change this sheet doesn't allow raises CharacterWrite::Invalid
      # there.
      class WritesController < ApplicationController
        include CharacterSheets

        # The app can't send most malformed bodies, so one sentence covers them.
        MALFORMED = "That change couldn't be read. Reload the sheet and try again.".freeze

        # Signed 32-bit integer columns in Postgres can't hold a larger count or coin balance.
        MAX_INTEGER = (1 << 31) - 1

        # The contract caps typed pad amounts at six digits.
        MAX_AMOUNT = 999_999

        before_action :set_character, :require_lock_version

        rescue_from(CharacterWrite::Invalid) { |error| render_invalid(error.message) }
        rescue_from(ActionDispatch::Http::Parameters::ParseError) { render_invalid(MALFORMED) }
        rescue_from ActiveRecord::StaleObjectError do
          render json: { error: { code: "stale_version" } }, status: :conflict
        end

        private

        # From the path alone. `params` would parse the body too, and a missing character is refused before that.
        def set_character
          @character = find_exact(Current.user.characters, request.path_parameters[:character_id])
        end

        def require_lock_version
          refuse_malformed unless body_params[:lock_version].is_a?(Integer)
        end

        # The change as sent. Not `params`, where the query string can fill in a field the body left out.
        def body_params = request.request_parameters

        def refuse_malformed
          raise CharacterWrite::Invalid, MALFORMED
        end

        # Postgres can't store the NUL character, which pasted text could contain.
        #
        # @param text [String] - Text the player typed or pasted.
        def refuse_hidden_character(text)
          return unless text.include?("\0")

          raise CharacterWrite::Invalid, "Paste that as plain text, because it has a hidden character that can't be saved."
        end

        # @param message [String] - One sentence to show the player.
        def render_invalid(message)
          render json: { error: { code: "invalid_input", message: message } }, status: :unprocessable_content
        end

        # Makes the change and answers with the whole saved sheet. The block gets what CharacterWrite.call yields.
        def write_sheet(&change)
          sheet = Character.transaction do
            CharacterWrite.call(@character, body_params[:lock_version], &change)
            # Read while the character is still locked. Otherwise another device's change could be in the
            # reply, and the app would take it for the player's own.
            read_sheet(@character.id.to_s)
          end
          render json: sheet
        end
      end
    end
  end
end
