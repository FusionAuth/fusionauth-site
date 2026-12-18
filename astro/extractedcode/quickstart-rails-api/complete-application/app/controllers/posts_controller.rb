class PostsController < ApplicationController
  include Security

  before_action -> { require_role("free", "premium") }, only: :read
  before_action -> { require_role("premium") }, only: :write

  POSTS = {
    "00000000-0000-0000-0000-000000000001" => { uuid: "00000000-0000-0000-0000-000000000001", userId: "00000000-0000-0000-0000-222222222222", text: "Welcome to the forum." }
  }

  def read
    render json: POSTS.values
  end

  def write
    uuid = params[:uuid]
    user_id = @claims["sub"]
    post = POSTS[uuid]
    return render json: { error: "You may edit only your own posts." }, status: :forbidden if post && post[:userId] != user_id

    POSTS[uuid] = { uuid: uuid, userId: user_id, text: params[:text] }
    render json: "Write successful".to_json
  end
end
