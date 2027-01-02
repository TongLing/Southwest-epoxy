module ApplicationHelper
  # Files in public/ are cached by browsers for a long time, so the URL has to change whenever the
  # content does. File dates can't be used: Laravel Cloud sets them to the same value on every deploy.
  def versioned_path(path)
    "#{path}?v=#{Digest::MD5.file(Rails.public_path.join(path.delete_prefix("/"))).hexdigest.first(12)}"
  end
end
