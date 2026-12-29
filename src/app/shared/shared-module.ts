import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule, RouterOutlet } from '@angular/router';

import { SearchBarComponent } from './components/search-bar/search-bar.component';
import { LoaderComponent } from './components/loader/loader.component';
import { SkeletonLoaderComponent } from './components/skeleton-loader/skeleton-loader.component';
import { PaginationComponent } from './components/pagination/pagination.component';

const modules = [CommonModule, FormsModule, ReactiveFormsModule, RouterOutlet, RouterModule];
const sharedComponents = [SearchBarComponent, LoaderComponent, SkeletonLoaderComponent, PaginationComponent];

@NgModule({
  declarations: [],
  imports: [...modules, ...sharedComponents],
  exports: [...modules, ...sharedComponents]
})
export class SharedModule { }
