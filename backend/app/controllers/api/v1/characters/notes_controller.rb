module Api
  module V1
    module Characters
      class NotesController < WritesController
        def update
          notes = body_params[:notes]
          # Without the key check, a body that left the notes out would clear them.
          refuse_malformed unless body_params.key?(:notes) && (notes.nil? || notes.is_a?(String))
          refuse_hidden_character(notes) if notes

          # Not `presence`, which would also drop a note of only spaces and line breaks.
          write_sheet { |character| character.notes = notes == "" ? nil : notes }
        end
      end
    end
  end
end
