# A long rest, which needs at least 1 hit point at the start. `preview` and `take` work from the same numbers.
class LongRest < Rest
  REFILLED_BY = %w[short_rest long_rest].freeze
  EXHAUSTION_LINE = "One level lower with food and drink".freeze

  # @param character [Character] - The character who rests, without unsaved changes.
  # @param split [Array<Hash>, nil] - The contract's `recovery`, with string keys and already checked for shape. Nil
  #   restores the largest dice first.
  # @param ate_and_drank [Boolean, nil] - Nil until answered. Ignored without exhaustion.
  # @raise [CharacterWrite::Invalid] - When this sheet can't take that rest.
  def initialize(character, split, ate_and_drank)
    super(character)
    raise CharacterWrite::Invalid, "A long rest needs at least 1 hit point at the start." if character.current_hit_points == 0

    @exhaustion = character.character_effects.find { |effect| effect.state.key?("level") }
    @unanswered = @exhaustion && ate_and_drank.nil?
    @fed = @exhaustion && ate_and_drank
    # Dice of an unknown size count as the smallest. Equal dice stay in the sheet's order.
    @spent_pools = @dice_pools.select { |pool| missing(pool).positive? }.sort_by.with_index { |pool, i| [ -die(pool).to_i, i ] }
    @recovered = split ? chosen_split(split) : default_split
  end

  # @return [Hash] - The contract's LongRestPreview.
  def preview
    endings = endings("long_rest")
    endings[:unchanged].reject! { |row| row[:kind] == "exhaustion" } if @fed
    {
      length: "long",
      lock_version: @character.lock_version,
      changes: hit_point_rows + refill_rows + hit_dice_rows + exhaustion_rows,
      **endings,
      needs: @unanswered ? [ "food_and_drink" ] : [],
      recovery: { total: total, adjustable: adjustable?, pools: @spent_pools.map { |pool| pool_row(pool) } },
    }
  end

  # @param rows [CharacterWrite] - The write that saves it all.
  # @raise [CharacterWrite::Invalid] - When the food and drink question is still open.
  def take(rows)
    raise CharacterWrite::Invalid, "Answer the food and drink question first." if @unanswered

    @character.assign_attributes(current_hit_points: rested_hit_points, temporary_hit_points: 0)
    refills.each { |pool| set_uses(rows, pool, pool[:maximum]) }
    @recovered.each { |pool, count| set_uses(rows, pool, pool[:current] + count) }
    lower_exhaustion(rows) if @fed
    @expiry.end_effects(rows, @expiry.due_on("long_rest"))
  end

  private

  # Dice spent from a pool. One above its maximum, or without a known one, has none to get back.
  def missing(pool) = [ pool[:maximum].to_i - pool[:current], 0 ].max

  # Half of all the character's dice, spent or not. One allowance covers every class.
  def allowance = [ total_dice / 2, 1 ].max

  def total_dice = @dice_pools.sum { |pool| pool[:maximum].to_i }

  def spent_dice = @spent_pools.sum { |pool| missing(pool) }

  def total = [ allowance, spent_dice ].min

  # Two pools can trade dice only while some stay spent.
  def adjustable? = @spent_pools.many? && total < spent_dice

  def default_split
    left = total
    @spent_pools.index_with do |pool|
      count = [ missing(pool), left ].min
      left -= count
      count
    end
  end

  def chosen_split(split)
    counts = Hash.new(0)
    split.each { |row| counts[dice_pool(row["resource_id"])] += row["count"] }
    counts.each do |pool, count|
      raise CharacterWrite::Invalid, "#{pool[:name]}: #{missing(pool)} to recover at most." if count > missing(pool)
    end
    raise CharacterWrite::Invalid, "Recovered hit dice have to add up to #{total}." unless counts.values.sum == total

    @spent_pools.index_with { |pool| counts[pool] }
  end

  # An unknown current or maximum leaves the number alone, and so does one already above the maximum.
  def rested_hit_points
    current, maximum = @character.current_hit_points, @character.maximum_hit_points
    current && maximum ? [ current, maximum ].max : current
  end

  def lower_exhaustion(rows)
    level = @exhaustion.state["level"] - 1
    return @expiry.end_effects(rows, [ @exhaustion ]) if level.zero?

    @exhaustion.state = { level: level }
    rows.save(@exhaustion)
  end

  def hit_point_rows
    before, temporary = @character.current_hit_points, @character.temporary_hit_points
    rows = []
    rows << change_row("hit_points", "Hit points", "All of them", before, rested_hit_points) if rested_hit_points != before
    if temporary.positive?
      rows << change_row("temporary_hit_points", "Temporary hit points", "Gone after a long rest", temporary, 0)
    end
    rows
  end

  # All spell slots share one row, before the other pools.
  def refill_rows
    slots, others = refills.partition { |pool| pool[:kind] == "spell_slots" }
    rows = others.map do |pool|
      detail = pool[:reset_on] == "short_rest" ? "Also back after a short rest" : REFILLS.fetch("long_rest")
      pool_change(pool, detail, pool[:maximum])
    end
    slots.any? ? [ slots_row(slots), *rows ] : rows
  end

  # @param refilled [Array<Hash>] - The slot levels that come back. The numbers count every level.
  def slots_row(refilled)
    slots = @pools.select { |pool| pool[:kind] == "spell_slots" }
    full = slots.select { |pool| pool[:maximum] && pool[:current] >= pool[:maximum] }
    detail = "#{levels(refilled)} level"
    detail += ". #{levels(full)} #{full.one? ? "is" : "are"} full." if full.any?
    before = slots.sum { |pool| pool[:current] }
    change_row("spell_slots", "Spell slots", detail, before, before + refilled.sum { |pool| missing(pool) })
  end

  def levels(slots) = slots.map { |pool| pool[:slot_level].ordinalize }.to_sentence(last_word_connector: " and ")

  # A pool the split gives nothing keeps its row, because the player changes the split there.
  def hit_dice_rows
    pools = { 1 => "", 2 => " between both pools" }
      .fetch(@dice_pools.size) { |size| " between all #{SheetText.count_word(size)} pools" }
    detail = "Up to half of #{total_dice}#{pools}#{", rounded down" if total_dice.odd?}, so #{allowance}"
    detail = "Up to half of 1, but at least 1" if total_dice == 1
    @recovered.map { |pool, count| pool_change(pool, detail, pool[:current] + count) }
  end

  def exhaustion_rows
    return [] unless @fed

    level = @exhaustion.state["level"]
    [ change_row("exhaustion", "Exhaustion", EXHAUSTION_LINE, level, level - 1) ]
  end

  def pool_row(pool)
    { resource_id: pool[:id], name: pool[:name], die: die(pool), missing: missing(pool), recovered: @recovered[pool] }
  end
end
