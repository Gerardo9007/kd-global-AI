from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    employee_no: str = Field(min_length=1, max_length=20)
    password: str = Field(min_length=8, max_length=128)


class UserBrief(BaseModel):
    user_id: str
    employee_no: str
    name: str
    roles: list[str]


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "Bearer"
    expires_in: int
    user: UserBrief


class RefreshRequest(BaseModel):
    refresh_token: str
