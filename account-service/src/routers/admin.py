from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from core.database import SessionDep
from core.dependencies import CurrentAdmin, get_primary_admin_id
from src.schemas.users import UserAdminRead, UserAdminUpdate
from src.models.users import User

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users", response_model=list[UserAdminRead], dependencies=CurrentAdmin)
async def get_users(session: SessionDep):
  query = select(User).order_by(User.id)
  result = await session.execute(query)
  return result.scalars().all()


@router.get("/user/{user_id}", response_model=UserAdminRead, dependencies=CurrentAdmin)
async def admin_get_user(user_id: int, session: SessionDep):
  query = select(User).where(User.id == user_id)
  result = await session.execute(query)
  user = result.scalar_one_or_none()

  if not user:
    raise HTTPException(status_code=404, detail="User not found")

  return user


@router.patch("/user/{user_id}", response_model=UserAdminRead, dependencies=CurrentAdmin)
async def admin_update_user(user_id: int, user_data: UserAdminUpdate, session: SessionDep):
  query = select(User).where(User.id == user_id)
  result = await session.execute(query)
  db_user = result.scalar_one_or_none()

  if not db_user:
    raise HTTPException(status_code=404, detail="User not found")

  update_data = user_data.model_dump(exclude_unset=True)
  if update_data.get("is_active") is False and db_user.id == await get_primary_admin_id(session):
    raise HTTPException(
      status_code=status.HTTP_403_FORBIDDEN,
      detail="Primary admin account cannot be deactivated",
    )

  for key, value in update_data.items():
    setattr(db_user, key, value)

  session.add(db_user)
  await session.commit()
  await session.refresh(db_user)

  return db_user


@router.delete("/user/{user_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=CurrentAdmin)
async def admin_delete_user(user_id: int, session: SessionDep):
  query = select(User).where(User.id == user_id).options(selectinload(User.roles))
  db_user = (await session.execute(query)).scalar_one_or_none()

  if db_user is None:
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

  if db_user.id == await get_primary_admin_id(session):
    raise HTTPException(
      status_code=status.HTTP_403_FORBIDDEN,
      detail="Primary admin account cannot be deleted",
    )

  await session.delete(db_user)
  await session.commit()