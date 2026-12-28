# Refuses a JSON body that isn't UTF-8 while it's being parsed, like any other broken JSON.
#
# Rails' parser lets the bytes through, and a later check raises an error that no controller can rescue. Every
# such request would then get Rails' own 400, before the token or the character is looked at.
ActiveSupport.on_load(:action_dispatch_request) do
  parse = parameter_parsers.fetch(:json)

  self.parameter_parsers = parameter_parsers.merge(
    json: ->(body) {
      # Rails turns any error raised here into a ParseError, which WritesController answers.
      raise EncodingError, "JSON must be UTF-8" unless body.dup.force_encoding(Encoding::UTF_8).valid_encoding?

      parse.call(body)
    },
  )
end
