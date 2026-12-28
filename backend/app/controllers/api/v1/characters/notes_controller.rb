module Api
  module V1
    module Characters
      class NotesController < WritesController
        def update
          notes = body_params[:notes]
          # Without the key check, a body that left the notes out would clear them.
          refuse_malformed unless body_params.key?(:notes) && (notes.nil? || notes.is_a?(String))

          # Postgres can't store this one character, which pasted text could contain.
          if notes&.include?("\0")
            raise CharacterWrite::Invalid, "Paste these notes as plain text, because they have a hidden character that can't be saved."
          end

          # Not `presence`, which would also drop a note of only spaces and line breaks.
          write_sheet { |character| character.notes = notes == "" ? nil : notes }
        end
      end
    end
  end
end
