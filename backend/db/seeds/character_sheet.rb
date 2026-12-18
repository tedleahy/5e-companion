# Adds the stored inputs for a complete sheet to an existing list character.
class CharacterSheetSeed
  # @param character [Character] - The demo row with its classes in list order.
  # @param source [ContentSource] - The freshly imported official SRD.
  def initialize(character, source)
    @character = character
    @source = source
    @classes = character.character_classes.order(:position).to_a
  end

  # @param data [Hash] - One parsed sheet seed, with string keys.
  def apply(data)
    @character.update!(data.fetch("facts").merge(
      race: catalog(Race, @character.race_name.parameterize),
      subrace: catalog(Subrace, @character.subrace_name == "Rock gnome" ? "rock-gnome" : nil)
    ))
    subclasses = { "Champion" => "champion", "Life domain" => "life", "the Fiend" => "fiend" }
    @classes.each do |row|
      row.update!(catalog_class: catalog(CatalogClass, row.name.downcase),
        subclass: catalog(Subclass, subclasses[row.subclass_name]))
    end
  end

  private

  # Nil keys mark saved names with no SRD record, such as Divination.
  def catalog(model, key)
    model.active.find_by!(content_source: @source, external_key: key) if key
  end
end
