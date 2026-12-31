# What both lengths of rest share: the pools that refill, the effects that end and what stays as it was. Use a
# subclass inside CharacterWrite.call, so nothing else changes the character while it's worked out.
#
# A subclass lists the reset_on values it refills in REFILLED_BY, says what a stay at the same level of exhaustion
# means in EXHAUSTION_LINE, and defines `preview` and `take`. Both work from the methods here, so a preview can't
# promise something else.
class Rest
  # When a pool comes back, by its reset_on. One refilled by hand has a line of its own.
  REFILLS = {
    "short_rest" => "Back after a short rest", "long_rest" => "Back after a long rest", "dawn" => "Back at dawn",
  }.freeze

  # What ends an effect, by its triggers. The first match is used, so "any rest" comes before either alone.
  UNTIL = {
    %w[short_rest long_rest] => "any rest", %w[short_rest] => "a short rest", %w[long_rest] => "a long rest",
    %w[hit_points_regained] => "hit points rise above 0", %w[concentration_end] => "concentration ends",
    %w[source_end] => "its source ends",
  }.freeze

  # @param character [Character] - The character who rests, without unsaved changes.
  def initialize(character)
    @character = character
    @sheet = CharacterSheet.new(character)
    @pools = @sheet.resources.resources
    @dice_pools = @pools.select { |pool| pool[:kind] == "hit_dice" }
    @rows = character.character_resources.index_by { |row| row.id.to_s }
    @expiry = EffectExpiry.new(character)
  end

  private

  # The pools this rest fills, as SheetResources gives them. One with no known maximum can't be filled, and
  # one above its maximum isn't lowered.
  def refills
    @pools.select do |pool|
      self.class::REFILLED_BY.include?(pool[:reset_on]) && pool[:kind] != "hit_dice" &&
        pool[:maximum] && pool[:current] < pool[:maximum]
    end
  end

  # @param id [String] - A pool the player chose.
  def dice_pool(id)
    @dice_pools.find { |pool| pool[:id] == id } || raise(CharacterWrite::Invalid, "Those hit dice aren't on this sheet.")
  end

  def die(pool) = @sheet.resources.hit_die(@rows.fetch(pool[:id]))

  def set_uses(rows, pool, current)
    resource = @rows.fetch(pool[:id])
    resource.current = current
    rows.save(resource)
  end

  # One of the preview's `changes`.
  def change_row(kind, name, detail, before, after, resource_id: nil)
    { kind: kind, resource_id: resource_id, name: name, detail: detail, before: before, after: after }
  end

  def pool_change(pool, detail, after)
    kind = pool[:kind] == "hit_dice" ? "hit_dice" : "resource"
    change_row(kind, pool[:name], detail, pool[:current], after, resource_id: pool[:id])
  end

  # @param events [Array<String>] - What the rest makes happen, as EffectExpiry#due_on takes it.
  # @return [Hash] - The preview's `ends` and `unchanged`.
  def endings(*events)
    ending = @expiry.due_on(*events).sort_by(&:id)
    staying = @character.character_effects.sort_by(&:id) - ending
    {
      ends: ending.map { |effect| { effect_id: effect.id.to_s, name: name(effect), detail: ending_line(effect) } },
      unchanged: staying.map { |effect| staying_row(effect) } + waiting_rows,
    }
  end

  def name(effect) = (effect.condition || effect).name

  def ending_line(effect) = duration(effect).delete_prefix("Until ").upcase_first

  def staying_row(effect)
    detail = duration(effect)
    # A short rest takes an hour. A long rest ends these, so they never stay after one.
    detail += ". An hour's rest doesn't reach it." if detail.start_with?("Concentration, 8 hours")
    row = { kind: "effect", effect_id: effect.id.to_s, resource_id: nil, name: name(effect), detail: detail,
            current: nil, maximum: nil, }
    level = effect.state["level"]
    return row unless level

    row.merge(kind: "exhaustion", effect_id: nil, detail: self.class::EXHAUSTION_LINE, current: level, maximum: 6)
  end

  # Nothing stores this as text. The data model says how each length is stored.
  def duration(effect)
    triggers = effect.expiry_triggers
    left = effect.remaining_rounds
    line = "#{left} #{"round".pluralize(left)} left" if left
    line ||= "Until #{UNTIL.find { |events, _| (events - triggers).empty? }&.last || "you end it"}"
    return line unless effect.is_concentration

    hours = { "Until any rest" => "1 hour", "Until a long rest" => "8 hours" }[line]
    return "Concentration, #{line.downcase_first}" unless hours

    path = effect.source_character_spell
    level = @sheet.casting.path_casting(path)[:cast_at_level] if path
    "Concentration, #{hours}#{" at #{level.ordinalize} level" if level}"
  end

  # The pools this rest leaves below their maximum. All spell slots share one row when any level is, and a level
  # above its maximum can't hide that.
  def waiting_rows
    kept = @pools.reject { |pool| pool[:kind] == "hit_dice" || pool[:unlimited] } - refills
    slots, others = kept.partition { |pool| pool[:kind] == "spell_slots" }
    waiting = ->(pool) { pool[:maximum].nil? || pool[:current] < pool[:maximum] }
    rows = others.select(&waiting)
    rows.unshift(slots_total(slots)) if slots.any?(&waiting)
    rows.map do |pool|
      { kind: pool[:id] ? "resource" : "spell_slots", effect_id: nil, resource_id: pool[:id], name: pool[:name],
        detail: waiting_line(pool), current: pool[:current], maximum: pool[:maximum], }
    end
  end

  # One unknown maximum makes the total unknown.
  def slots_total(slots)
    maximum = slots.sum { |pool| pool[:maximum] } if slots.all? { |pool| pool[:maximum] }
    slots.first.merge(id: nil, name: "Spell slots", current: slots.sum { |pool| pool[:current] }, maximum: maximum)
  end

  def waiting_line(pool)
    if pool[:reset_on] == "manual"
      refill = @sheet.resources.manifest_line(@rows[pool[:id]], "resource_refill") if pool[:id]
      return "#{refill || "Refilled by hand"}, never by resting"
    end

    pool[:maximum] ? REFILLS.fetch(pool[:reset_on]) : "No maximum recorded, so resting can't refill it"
  end
end
