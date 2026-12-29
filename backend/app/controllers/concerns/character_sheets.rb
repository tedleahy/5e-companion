# Finds the signed-in player's characters and answers with their sheets, for reads and writes alike.
module CharacterSheets
  extend ActiveSupport::Concern

  # The request names a row this player doesn't have. Not Rails' RecordNotFound, because reading a sheet
  # raises that when the SRD catalog is missing, and the character isn't what's missing then.
  class NotFound < StandardError; end

  included do
    rescue_from NotFound do
      render json: { error: { code: "not_found" } }, status: :not_found
    end
  end

  private

  # Active Record casts ids such as "1oops" to 1. This only accepts an id exactly as the API sends it.
  #
  # @param rows [ActiveRecord::Relation] - The rows this player may use, such as one character's resources.
  # @param id [String] - The id from the request.
  # @raise [NotFound] - When no row has that id, which answers 404.
  def find_exact(rows, id)
    row = rows.find_by(id: id)
    return row if row && row.id.to_s == id

    raise NotFound
  end

  # @param id [String] - The character's id from the request.
  # @return [Hash] - The whole sheet, in the shape the API answers with.
  # @raise [NotFound] - When the player has no character with that id.
  def read_sheet(id)
    CharacterSheet.new(find_exact(Current.user.characters.with_sheet_rows, id)).to_h
  end
end
