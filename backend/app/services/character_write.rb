# The one way to change a character and the rows it owns. Everything a request changes is saved together,
# or not at all, and adds exactly one to the character's lock_version.
class CharacterWrite
  # The sheet doesn't allow the change. The message is one sentence to show the player.
  class Invalid < StandardError; end

  # Runs a change while nothing else can write to the character.
  #
  # @param character [Character] - The character to change, without unsaved changes. It's reloaded first.
  # @param lock_version [Integer] - The version of the sheet the player acted on.
  # @yieldparam character [Character] - The same character. Assign its fields and leave saving to this method.
  # @yieldparam rows [CharacterWrite] - Saves and removes the rows it owns.
  # @raise [ActiveRecord::StaleObjectError] - When the character has another version. Nothing has run.
  def self.call(character, lock_version)
    character.with_lock do
      raise ActiveRecord::StaleObjectError.new(character, "write") unless character.lock_version == lock_version

      rows = new
      yield character, rows

      if character.has_changes_to_save?
        character.save!
      elsif rows.changed?
        character.touch
      end
    end
  end

  def initialize
    @changed = false
  end

  # @param row [ApplicationRecord] - A new or edited row the character owns.
  def save(row)
    row.save!
    @changed ||= row.saved_changes?
  end

  # @param row [ApplicationRecord] - A saved row the character owns.
  def destroy(row)
    row.destroy!
    @changed = true
  end

  def changed? = @changed
end
