namespace :srd do
  desc "Import the bundled 2014 SRD into the official catalog"
  task import: :environment do
    source = SrdImporter.new.call
    puts "Imported #{source.name} (#{source.upstream_revision}) at #{source.imported_at}"
  end
end
